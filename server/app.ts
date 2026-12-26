import crypto from 'node:crypto';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import {
  computeMealEntry,
  computeReportTotals,
  isSafeHttpUrl,
  normalizeWhatsAppUrl,
  type DailyReport,
  type MealEntry,
  type UserRole,
} from '../src/types.ts';
import {
  commitState,
  constantTimeEqualString,
  createSession,
  createUserRecord,
  getAdminPasscodeOverride,
  getCloudSyncStatus,
  getScopedWorkspacePayload,
  getState,
  hasAdminClaimed,
  hashPassword,
  hydrateFromSupabaseIfConfigured,
  isSupabaseConfigured,
  isValidRole,
  persistSessionsNow,
  pushAllStateToSupabase,
  resolveSession,
  revokeSession,
  revokeUserSessions,
  sanitizeUser,
  subscribeChanges,
  verifyPassword,
} from './store.ts';

dotenv.config();

interface AuthRequest extends Request {
  session?: {
    userId: string;
    role: UserRole;
    fullName: string;
    username: string;
    unitName: string;
    token: string;
  };
}

export const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({ limit: '1mb' }));

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  if (req.secure || req.headers['x-forwarded-proto'] === 'https') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
});

// Prevent Android WebView / APK / CDN proxies from serving stale API responses or updates
app.use('/api', (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  res.setHeader('Surrogate-Control', 'no-store');
  next();
});

const MAX_PASSWORD_LENGTH = 256;
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const RATE_LIMIT_MAX_ATTEMPTS = 10;
const RATE_LIMIT_MAX_IP_ATTEMPTS = 30;
const DUMMY_PASSWORD_SALT = crypto.randomBytes(16).toString('hex');
const DUMMY_PASSWORD_HASH = crypto.scryptSync('dummy-timing-shield', DUMMY_PASSWORD_SALT, 64).toString('hex');

const rateLimitBuckets = new Map<string, { count: number; resetAt: number }>();

function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim().slice(0, 64);
  }
  return (req.ip || req.socket.remoteAddress || 'unknown').slice(0, 64);
}

function isRateLimited(bucketKey: string, maxAttempts: number): boolean {
  const now = Date.now();
  if (rateLimitBuckets.size > 5000) {
    for (const [k, v] of rateLimitBuckets.entries()) {
      if (v.resetAt <= now) rateLimitBuckets.delete(k);
    }
  }
  const entry = rateLimitBuckets.get(bucketKey);
  if (!entry || entry.resetAt <= now) return false;
  return entry.count >= maxAttempts;
}

function recordFailedAttempt(bucketKey: string): void {
  const now = Date.now();
  const entry = rateLimitBuckets.get(bucketKey);
  if (!entry || entry.resetAt <= now) {
    rateLimitBuckets.set(bucketKey, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

function clearRateLimit(bucketKey: string): void {
  rateLimitBuckets.delete(bucketKey);
}

function cleanText(val: unknown, maxLen = 160): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function cleanUsername(val: unknown): string {
  if (typeof val !== 'string') return '';
  return val.trim().toLowerCase().slice(0, 48);
}

function isValidDateString(val: unknown): val is string {
  return typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val);
}

function toFiniteNumber(val: unknown, fallback = 0): number {
  const n = typeof val === 'number' ? val : Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function parseMealEntry(raw: unknown): MealEntry {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return computeMealEntry({
    cookedMeals: toFiniteNumber(obj.cookedMeals, 0),
    servedMeals: toFiniteNumber(obj.servedMeals, 0),
    studentCount: toFiniteNumber(obj.studentCount, 0),
    amount: toFiniteNumber(obj.amount, 0),
    ingredients: cleanText(obj.ingredients, 500),
  });
}

function sanitizeSocialUrl(val: unknown, isWhatsApp = false): string {
  const raw = cleanText(val, 300);
  if (!raw) return '';
  if (isWhatsApp) return normalizeWhatsAppUrl(raw);
  return isSafeHttpUrl(raw) ? raw : '';
}

const SESSION_COOKIE_NAME = 'taklufati_session';
const SESSION_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 365 * 10; // 10 years (until explicit logout)

function parseCookieHeader(cookieHeader: string | undefined, name: string): string {
  if (!cookieHeader) return '';
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const eqIdx = part.indexOf('=');
    if (eqIdx === -1) continue;
    const key = part.slice(0, eqIdx).trim();
    if (key !== name) continue;
    const rawVal = part.slice(eqIdx + 1).trim();
    try {
      return decodeURIComponent(rawVal);
    } catch {
      return rawVal;
    }
  }
  return '';
}

function setSessionCookie(res: Response, rawToken: string): void {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(rawToken)}; Path=/; Max-Age=${SESSION_COOKIE_MAX_AGE_SECONDS}; HttpOnly; Secure; SameSite=None; Partitioned`,
  );
}

function clearSessionCookie(res: Response): void {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`,
  );
}

function isTrustedCookieOrigin(req: Request): boolean {
  if (req.headers['x-requested-with'] === 'taklufati-spa') return true;
  const originHeader = req.headers.origin;
  if (typeof originHeader !== 'string' || !originHeader) return false;
  try {
    const originHost = new URL(originHeader).host.toLowerCase();
    const forwardedHost =
      typeof req.headers['x-forwarded-host'] === 'string'
        ? req.headers['x-forwarded-host'].split(',')[0].trim().toLowerCase()
        : '';
    const directHost = typeof req.headers.host === 'string' ? req.headers.host.trim().toLowerCase() : '';
    return Boolean(
      (forwardedHost && originHost === forwardedHost) || (directHost && originHost === directHost),
    );
  } catch {
    return false;
  }
}

function extractRequestToken(req: Request): { token: string; usedCookie: boolean } {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    return { token: header.slice('Bearer '.length).trim(), usedCookie: false };
  }
  const cookieToken = parseCookieHeader(req.headers.cookie, SESSION_COOKIE_NAME);
  if (cookieToken) {
    return { token: cookieToken, usedCookie: true };
  }
  return { token: '', usedCookie: false };
}

async function requireAuth(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const { token, usedCookie } = extractRequestToken(req);
    if (!token) {
      res.status(401).json({ error: 'يرجى تسجيل الدخول للمتابعة.' });
      return;
    }
    const isMutation =
      req.method === 'POST' ||
      req.method === 'PUT' ||
      req.method === 'PATCH' ||
      req.method === 'DELETE';
    if (usedCookie && isMutation && !isTrustedCookieOrigin(req)) {
      res.status(403).json({ error: 'تم رفض الطلب لأسباب أمنية.' });
      return;
    }
    const sess = await resolveSession(token);
    if (!sess) {
      if (usedCookie) clearSessionCookie(res);
      res.status(401).json({ error: 'انتهت صلاحية الجلسة، يرجى تسجيل الدخول مجدداً.' });
      return;
    }
    req.session = { ...sess, token };
    next();
  } catch (err) {
    console.error('Auth verification error:', err);
    res.status(500).json({ error: 'تعذّر التحقق من الجلسة حالياً.' });
  }
}

function requireAdmin(req: AuthRequest, res: Response, next: NextFunction): void {
  if (!req.session || req.session.role !== 'admin') {
    res.status(403).json({ error: 'هذه الصفحة متاحة لمدير التطبيق فقط.' });
    return;
  }
  next();
}

// ---------- Auth Endpoints ----------

app.get('/api/auth/status', async (_req, res) => {
  await hydrateFromSupabaseIfConfigured(false);
  const state = getState();
  const hasOverride = getAdminPasscodeOverride().length > 0;
  const s = state.settings.socialLinks;
  res.json({
    needsSetup: !hasAdminClaimed() && !hasOverride,
    appTitle: state.settings.appTitle,
    cloudProvider: isSupabaseConfigured() ? 'supabase' : 'local',
    latestUpdate: state.latestUpdate ?? null,
    socialLinks: {
      facebook: isSafeHttpUrl(s.facebook) ? s.facebook : '',
      instagram: isSafeHttpUrl(s.instagram) ? s.instagram : '',
      youtube: isSafeHttpUrl(s.youtube) ? s.youtube : '',
      tiktok: isSafeHttpUrl(s.tiktok) ? s.tiktok : '',
      telegram: isSafeHttpUrl(s.telegram) ? s.telegram : '',
      whatsapp: normalizeWhatsAppUrl(s.whatsapp),
      contactNote: s.contactNote,
    },
  });
});

app.get('/api/auth/me', async (req: AuthRequest, res) => {
  const { token, usedCookie } = extractRequestToken(req);
  if (!token) {
    res.status(401).json({ error: 'لا توجد جلسة نشطة.' });
    return;
  }
  const sess = await resolveSession(token);
  if (!sess) {
    if (usedCookie) clearSessionCookie(res);
    res.status(401).json({ error: 'الجلسة غير صالحة.' });
    return;
  }
  const user = getState().users.find((u) => u.id === sess.userId);
  if (!user || !user.active) {
    if (usedCookie) clearSessionCookie(res);
    res.status(401).json({ error: 'الحساب غير متاح.' });
    return;
  }
  // Refresh persistent cookie lifetime on every app open so active users stay signed in
  if (usedCookie) setSessionCookie(res, token);
  res.json({
    user: sanitizeUser(user),
    workspace: getScopedWorkspacePayload(user.id, user.role),
  });
});

app.post('/api/auth/setup', async (req, res) => {
  const ipKey = `setup:${getClientIp(req)}`;
  if (isRateLimited(ipKey, RATE_LIMIT_MAX_ATTEMPTS)) {
    res.status(429).json({ error: 'محاولات كثيرة جداً. يرجى الانتظار قليلاً ثم المحاولة.' });
    return;
  }
  await hydrateFromSupabaseIfConfigured(true);
  if (hasAdminClaimed()) {
    res.status(409).json({ error: 'تم إعداد حساب المدير مسبقاً. يرجى تسجيل الدخول.' });
    return;
  }
  const fullName = cleanText(req.body?.fullName, 80);
  const username = cleanUsername(req.body?.username);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const appTitle = cleanText(req.body?.appTitle, 120);

  if (fullName.length < 2) {
    recordFailedAttempt(ipKey);
    res.status(400).json({ error: 'يرجى إدخال الاسم الكامل للمدير.' });
    return;
  }
  if (!/^[a-z0-9._-]{3,40}$/.test(username)) {
    recordFailedAttempt(ipKey);
    res.status(400).json({ error: 'اسم المستخدم يجب أن يكون 3 أحرف إنجليزية أو أرقام على الأقل بدون مسافات.' });
    return;
  }
  if (password.length < 6 || password.length > MAX_PASSWORD_LENGTH) {
    recordFailedAttempt(ipKey);
    res.status(400).json({ error: 'كلمة المرور يجب أن تكون بين 6 و 256 حرفاً.' });
    return;
  }

  const state = getState();
  if (appTitle) state.settings.appTitle = appTitle;

  const admin = createUserRecord({
    fullName,
    username,
    password,
    role: 'admin',
    unitName: 'الإدارة العامة',
  });
  admin.lastLoginAt = new Date().toISOString();
  const sync = await commitState({ userToUpsert: admin, syncSettings: true });
  const token = createSession(admin);
  await persistSessionsNow();
  setSessionCookie(res, token);

  res.status(201).json({
    token,
    user: sanitizeUser(admin),
    workspace: getScopedWorkspacePayload(admin.id, admin.role),
    syncWarning: sync.ok ? undefined : sync.error,
  });
});

app.post('/api/auth/login', async (req, res) => {
  const clientIp = getClientIp(req);
  const username = cleanUsername(req.body?.username);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!username || !password || password.length > MAX_PASSWORD_LENGTH) {
    res.status(400).json({ error: 'يرجى إدخال اسم المستخدم وكلمة المرور.' });
    return;
  }

  const ipKey = `login-ip:${clientIp}`;
  const userKey = `login:${clientIp}:${username}`;
  if (
    isRateLimited(ipKey, RATE_LIMIT_MAX_IP_ATTEMPTS) ||
    isRateLimited(userKey, RATE_LIMIT_MAX_ATTEMPTS)
  ) {
    res.status(429).json({
      error: 'تم تجاوز الحد المسموح من محاولات الدخول. يرجى الانتظار 15 دقيقة ثم إعادة المحاولة.',
    });
    return;
  }

  await hydrateFromSupabaseIfConfigured(true);

  const state = getState();
  const passcodeOverride = getAdminPasscodeOverride();

  if (passcodeOverride && constantTimeEqualString(password, passcodeOverride)) {
    let admin = state.users.find((u) => u.username === username && u.role === 'admin');
    if (!admin) admin = state.users.find((u) => u.role === 'admin' && u.active);
    if (!admin) {
      admin = createUserRecord({
        fullName: 'مدير التطبيق',
        username,
        password: crypto.randomBytes(24).toString('hex'),
        role: 'admin',
        unitName: 'الإدارة العامة',
      });
    }
    if (!admin.active) {
      res.status(403).json({ error: 'هذا الحساب موقوف حالياً.' });
      return;
    }
    clearRateLimit(userKey);
    admin.lastLoginAt = new Date().toISOString();
    await commitState({ userToUpsert: admin });
    const token = createSession(admin);
    await persistSessionsNow();
    setSessionCookie(res, token);
    res.json({
      token,
      user: sanitizeUser(admin),
      workspace: getScopedWorkspacePayload(admin.id, admin.role),
    });
    return;
  }

  const user = state.users.find((u) => u.username === username);
  if (!user) {
    // Perform dummy scrypt check to avoid timing-based username enumeration
    verifyPassword(password, DUMMY_PASSWORD_HASH, DUMMY_PASSWORD_SALT);
    recordFailedAttempt(ipKey);
    recordFailedAttempt(userKey);
    res.status(401).json({ error: 'اسم المستخدم أو كلمة المرور غير صحيحة.' });
    return;
  }
  if (!verifyPassword(password, user.passwordHash, user.passwordSalt)) {
    recordFailedAttempt(ipKey);
    recordFailedAttempt(userKey);
    res.status(401).json({ error: 'اسم المستخدم أو كلمة المرور غير صحيحة.' });
    return;
  }
  if (!user.active) {
    res.status(403).json({ error: 'هذا الحساب موقوف. راجع مدير التطبيق.' });
    return;
  }

  clearRateLimit(userKey);
  user.lastLoginAt = new Date().toISOString();
  await commitState({ userToUpsert: user });
  const token = createSession(user);
  await persistSessionsNow();
  setSessionCookie(res, token);

  res.json({
    token,
    user: sanitizeUser(user),
    workspace: getScopedWorkspacePayload(user.id, user.role),
  });
});

app.post('/api/auth/logout', async (req: AuthRequest, res) => {
  const { token, usedCookie } = extractRequestToken(req);
  if (usedCookie && !isTrustedCookieOrigin(req)) {
    res.status(403).json({ error: 'تم رفض الطلب لأسباب أمنية.' });
    return;
  }
  if (token) {
    await hydrateFromSupabaseIfConfigured(true);
    revokeSession(token);
    await persistSessionsNow();
  }
  clearSessionCookie(res);
  res.json({ ok: true });
});

app.post('/api/auth/change-password', requireAuth, async (req: AuthRequest, res) => {
  const pwKey = `chpw:${req.session!.userId}:${getClientIp(req)}`;
  if (isRateLimited(pwKey, RATE_LIMIT_MAX_ATTEMPTS)) {
    res.status(429).json({ error: 'محاولات كثيرة جداً. يرجى الانتظار 15 دقيقة.' });
    return;
  }
  const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

  if (!currentPassword || !newPassword || currentPassword.length > MAX_PASSWORD_LENGTH) {
    res.status(400).json({ error: 'يرجى إدخال كلمة المرور الحالية وكلمة المرور الجديدة.' });
    return;
  }
  if (newPassword.length < 6 || newPassword.length > MAX_PASSWORD_LENGTH) {
    res.status(400).json({ error: 'كلمة المرور الجديدة يجب أن تكون بين 6 و 256 حرفاً.' });
    return;
  }

  await hydrateFromSupabaseIfConfigured(true);
  const state = getState();
  const user = state.users.find((u) => u.id === req.session!.userId);
  if (!user) {
    res.status(404).json({ error: 'الحساب غير موجود.' });
    return;
  }
  if (!verifyPassword(currentPassword, user.passwordHash, user.passwordSalt)) {
    recordFailedAttempt(pwKey);
    res.status(401).json({ error: 'كلمة المرور الحالية غير صحيحة.' });
    return;
  }
  clearRateLimit(pwKey);

  const { hash, salt } = hashPassword(newPassword);
  user.passwordHash = hash;
  user.passwordSalt = salt;

  // Revoke all previous sessions and issue a fresh rotated token for the current device
  revokeUserSessions(user.id);
  const newToken = createSession(user);
  await persistSessionsNow();
  setSessionCookie(res, newToken);
  const sync = await commitState({ userToUpsert: user });

  res.json({
    ok: true,
    token: newToken,
    syncWarning: sync.ok ? undefined : sync.error,
  });
});

// ---------- Workspace & Real-time SSE ----------

app.get('/api/workspace', requireAuth, async (req: AuthRequest, res) => {
  await hydrateFromSupabaseIfConfigured(false);
  res.json(getScopedWorkspacePayload(req.session!.userId, req.session!.role));
});

app.get('/api/events', requireAuth, (req: AuthRequest, res) => {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const sendEvent = (eventName: string, data: unknown) => {
    res.write(`event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  sendEvent('connected', { version: getState().version });

  const userId = req.session!.userId;
  const isAdmin = req.session!.role === 'admin';

  const unsubscribe = subscribeChanges((payload) => {
    if (payload.type === 'app_update') {
      sendEvent('app_update', { version: payload.version, updatedAt: payload.updatedAt });
      return;
    }
    if (isAdmin || !payload.targetOwnerId || payload.targetOwnerId === userId) {
      sendEvent('sync', { version: payload.version, updatedAt: payload.updatedAt });
    }
  });

  const keepAlive = setInterval(() => {
    res.write(': ping\n\n');
  }, 25000);

  req.on('close', () => {
    clearInterval(keepAlive);
    unsubscribe();
  });
});

// ---------- Meal Reports CRUD (Strictly Isolated Per User, Admin Sees/Edits All) ----------

function upsertReportRecord(
  reqUser: { userId: string; role: UserRole; fullName: string; username: string; unitName: string },
  body: Record<string, unknown>,
  existingId?: string,
): { error?: string; report?: DailyReport } {
  const state = getState();
  const date = isValidDateString(body.date) ? body.date : new Date().toISOString().slice(0, 10);
  const breakfast = parseMealEntry(body.breakfast);
  const lunch = parseMealEntry(body.lunch);
  const dinner = parseMealEntry(body.dinner);
  const notes = cleanText(body.notes, 400);
  const totals = computeReportTotals(breakfast, lunch, dinner);

  if (existingId) {
    const existing = state.reports.find((r) => r.id === existingId);
    if (!existing) return { error: 'التقرير غير موجود.' };
    if (reqUser.role !== 'admin' && existing.ownerId !== reqUser.userId) {
      return { error: 'لا يمكنك تعديل تقرير مستخدم آخر.' };
    }
    existing.date = date;
    existing.breakfast = breakfast;
    existing.lunch = lunch;
    existing.dinner = dinner;
    existing.totalCooked = totals.totalCooked;
    existing.totalServed = totals.totalServed;
    existing.totalStudents = totals.totalStudents;
    existing.totalAmount = totals.totalAmount;
    existing.avgCostPerCooked = totals.avgCostPerCooked;
    existing.avgCostPerServed = totals.avgCostPerServed;
    existing.avgCostPerStudent = totals.avgCostPerStudent;
    existing.notes = notes;
    existing.updatedAt = new Date().toISOString();
    return { report: existing };
  }

  let owner = {
    id: reqUser.userId,
    fullName: reqUser.fullName,
    username: reqUser.username,
    role: reqUser.role,
    unitName: reqUser.unitName,
  };
  if (reqUser.role === 'admin' && typeof body.ownerId === 'string' && body.ownerId.trim()) {
    const found = state.users.find((u) => u.id === body.ownerId);
    if (found) {
      owner = {
        id: found.id,
        fullName: found.fullName,
        username: found.username,
        role: found.role,
        unitName: found.unitName,
      };
    }
  }

  const clientId =
    typeof body.clientId === 'string' && /^[a-zA-Z0-9_-]{8,64}$/.test(body.clientId)
      ? body.clientId
      : `rep-${crypto.randomUUID().slice(0, 12)}`;

  const dup = state.reports.find((r) => r.id === clientId);
  if (dup) {
    if (reqUser.role !== 'admin' && dup.ownerId !== reqUser.userId) {
      return { error: 'لا يمكنك تعديل هذا التقرير.' };
    }
    dup.date = date;
    dup.breakfast = breakfast;
    dup.lunch = lunch;
    dup.dinner = dinner;
    dup.totalCooked = totals.totalCooked;
    dup.totalServed = totals.totalServed;
    dup.totalStudents = totals.totalStudents;
    dup.totalAmount = totals.totalAmount;
    dup.avgCostPerCooked = totals.avgCostPerCooked;
    dup.avgCostPerServed = totals.avgCostPerServed;
    dup.avgCostPerStudent = totals.avgCostPerStudent;
    dup.notes = notes;
    dup.updatedAt = new Date().toISOString();
    return { report: dup };
  }

  const nowIso = new Date().toISOString();
  const report: DailyReport = {
    id: clientId,
    ownerId: owner.id,
    ownerName: owner.fullName,
    ownerUsername: owner.username,
    ownerRole: owner.role,
    unitName: owner.unitName,
    date,
    breakfast,
    lunch,
    dinner,
    ...totals,
    notes,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  state.reports.unshift(report);
  return { report };
}

app.post('/api/reports', requireAuth, async (req: AuthRequest, res) => {
  await hydrateFromSupabaseIfConfigured(false);
  const result = upsertReportRecord(req.session!, (req.body ?? {}) as Record<string, unknown>);
  if (result.error || !result.report) {
    res.status(400).json({ error: result.error ?? 'تعذّر حفظ التقرير.' });
    return;
  }
  const sync = await commitState({
    reportToUpsert: result.report,
    targetOwnerId: result.report.ownerId,
  });
  res.status(201).json({
    report: result.report,
    workspace: getScopedWorkspacePayload(req.session!.userId, req.session!.role),
    syncWarning: sync.ok ? undefined : sync.error,
  });
});

app.put('/api/reports/:id', requireAuth, async (req: AuthRequest, res) => {
  await hydrateFromSupabaseIfConfigured(false);
  const result = upsertReportRecord(
    req.session!,
    (req.body ?? {}) as Record<string, unknown>,
    req.params.id,
  );
  if (result.error || !result.report) {
    const code = result.error?.includes('آخر') ? 403 : result.error?.includes('غير موجود') ? 404 : 400;
    res.status(code).json({ error: result.error ?? 'تعذّر تعديل التقرير.' });
    return;
  }
  const sync = await commitState({
    reportToUpsert: result.report,
    targetOwnerId: result.report.ownerId,
  });
  res.json({
    report: result.report,
    workspace: getScopedWorkspacePayload(req.session!.userId, req.session!.role),
    syncWarning: sync.ok ? undefined : sync.error,
  });
});

app.delete('/api/reports/:id', requireAuth, async (req: AuthRequest, res) => {
  await hydrateFromSupabaseIfConfigured(false);
  const state = getState();
  const idx = state.reports.findIndex((r) => r.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'التقرير غير موجود.' });
    return;
  }
  const target = state.reports[idx];
  if (req.session!.role !== 'admin' && target.ownerId !== req.session!.userId) {
    res.status(403).json({ error: 'لا يمكنك حذف تقرير مستخدم آخر.' });
    return;
  }
  state.reports.splice(idx, 1);
  const sync = await commitState({
    deletedReportIds: [target.id],
    targetOwnerId: target.ownerId,
  });
  res.json({
    ok: true,
    workspace: getScopedWorkspacePayload(req.session!.userId, req.session!.role),
    syncWarning: sync.ok ? undefined : sync.error,
  });
});

// Batch sync endpoint for flushing offline-queued reports upon reconnection
app.post('/api/reports/sync', requireAuth, async (req: AuthRequest, res) => {
  await hydrateFromSupabaseIfConfigured(false);
  const ops = Array.isArray(req.body?.operations) ? req.body.operations : [];
  let syncedCount = 0;
  const reportsToUpsert: DailyReport[] = [];
  const deletedReportIds: string[] = [];

  for (const op of ops.slice(0, 100)) {
    if (!op || typeof op !== 'object') continue;
    const action = op.action;
    if (action === 'upsert' && op.payload && typeof op.payload === 'object') {
      const result = upsertReportRecord(
        req.session!,
        op.payload as Record<string, unknown>,
        typeof op.reportId === 'string' ? op.reportId : undefined,
      );
      if (result.report) {
        reportsToUpsert.push(result.report);
        syncedCount += 1;
      }
    } else if (action === 'delete' && typeof op.reportId === 'string') {
      const state = getState();
      const idx = state.reports.findIndex((r) => r.id === op.reportId);
      if (idx !== -1) {
        const target = state.reports[idx];
        if (req.session!.role === 'admin' || target.ownerId === req.session!.userId) {
          state.reports.splice(idx, 1);
          deletedReportIds.push(target.id);
          syncedCount += 1;
        }
      }
    }
  }

  let syncWarning: string | undefined;
  if (syncedCount > 0) {
    const sync = await commitState({
      reportsToUpsert,
      deletedReportIds,
      targetOwnerId: req.session!.userId,
    });
    if (!sync.ok) syncWarning = sync.error;
  }
  res.json({
    syncedCount,
    workspace: getScopedWorkspacePayload(req.session!.userId, req.session!.role),
    syncWarning,
  });
});

// ---------- Admin-Only User Management ----------

app.post('/api/admin/users', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  await hydrateFromSupabaseIfConfigured(true);
  const fullName = cleanText(req.body?.fullName, 80);
  const username = cleanUsername(req.body?.username);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const role = req.body?.role;
  const unitName = cleanText(req.body?.unitName, 100) || 'الوحدة الرئيسية';

  if (fullName.length < 2) {
    res.status(400).json({ error: 'يرجى إدخال الاسم الكامل.' });
    return;
  }
  if (!/^[a-z0-9._-]{3,40}$/.test(username)) {
    res.status(400).json({ error: 'اسم المستخدم يجب أن يحتوي على 3 أحرف إنجليزية أو أرقام على الأقل بدون مسافات.' });
    return;
  }
  if (password.length < 6 || password.length > MAX_PASSWORD_LENGTH) {
    res.status(400).json({ error: 'كلمة المرور يجب أن تكون بين 6 و 256 حرفاً.' });
    return;
  }
  if (!isValidRole(role)) {
    res.status(400).json({ error: 'الدور الوظيفي غير صالح.' });
    return;
  }

  const state = getState();
  if (state.users.some((u) => u.username === username)) {
    res.status(409).json({ error: 'اسم المستخدم هذا محجوز لمستخدم آخر.' });
    return;
  }

  const user = createUserRecord({ fullName, username, password, role, unitName });
  const sync = await commitState({ userToUpsert: user });
  res.status(201).json({
    user: sanitizeUser(user),
    workspace: getScopedWorkspacePayload(req.session!.userId, req.session!.role),
    syncWarning: sync.ok ? undefined : sync.error,
  });
});

app.patch('/api/admin/users/:id', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  await hydrateFromSupabaseIfConfigured(true);
  const state = getState();
  const user = state.users.find((u) => u.id === req.params.id);
  if (!user) {
    res.status(404).json({ error: 'المستخدم غير موجود.' });
    return;
  }

  if (typeof req.body?.fullName === 'string' && req.body.fullName.trim().length >= 2) {
    user.fullName = cleanText(req.body.fullName, 80);
  }
  if (typeof req.body?.unitName === 'string' && req.body.unitName.trim()) {
    user.unitName = cleanText(req.body.unitName, 100);
  }
  if (typeof req.body?.username === 'string' && req.body.username.trim()) {
    const nextUsername = cleanUsername(req.body.username);
    if (!/^[a-z0-9._-]{3,40}$/.test(nextUsername)) {
      res.status(400).json({ error: 'صيغة اسم المستخدم غير صالحة.' });
      return;
    }
    if (state.users.some((u) => u.id !== user.id && u.username === nextUsername)) {
      res.status(409).json({ error: 'اسم المستخدم مستخدم من قبل شخص آخر.' });
      return;
    }
    user.username = nextUsername;
  }
  if (req.body?.role !== undefined) {
    if (!isValidRole(req.body.role)) {
      res.status(400).json({ error: 'الدور الوظيفي غير صالح.' });
      return;
    }
    if (user.id === req.session!.userId && req.body.role !== 'admin') {
      res.status(400).json({ error: 'لا يمكنك إزالة صلاحية المدير عن حسابك النشط.' });
      return;
    }
    user.role = req.body.role;
  }
  if (typeof req.body?.active === 'boolean') {
    if (user.id === req.session!.userId && !req.body.active) {
      res.status(400).json({ error: 'لا يمكنك إيقاف حسابك النشط.' });
      return;
    }
    user.active = req.body.active;
    if (!user.active) {
      revokeUserSessions(user.id);
      await persistSessionsNow();
    }
  }
  if (typeof req.body?.newPassword === 'string' && req.body.newPassword.length > 0) {
    if (req.body.newPassword.length < 6 || req.body.newPassword.length > MAX_PASSWORD_LENGTH) {
      res.status(400).json({ error: 'كلمة المرور الجديدة يجب أن تكون بين 6 و 256 حرفاً.' });
      return;
    }
    const { hash, salt } = hashPassword(req.body.newPassword);
    user.passwordHash = hash;
    user.passwordSalt = salt;
    revokeUserSessions(user.id);
    await persistSessionsNow();
  }

  const affectedReports: DailyReport[] = [];
  for (const rep of state.reports) {
    if (rep.ownerId === user.id) {
      rep.ownerName = user.fullName;
      rep.ownerUsername = user.username;
      rep.unitName = user.unitName;
      rep.ownerRole = user.role;
      affectedReports.push(rep);
    }
  }

  const sync = await commitState({
    userToUpsert: user,
    reportsToUpsert: affectedReports,
  });
  res.json({
    user: sanitizeUser(user),
    workspace: getScopedWorkspacePayload(req.session!.userId, req.session!.role),
    syncWarning: sync.ok ? undefined : sync.error,
  });
});

app.delete('/api/admin/users/:id', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  await hydrateFromSupabaseIfConfigured(true);
  const state = getState();
  if (req.params.id === req.session!.userId) {
    res.status(400).json({ error: 'لا يمكنك حذف حسابك النشط.' });
    return;
  }
  const idx = state.users.findIndex((u) => u.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'المستخدم غير موجود.' });
    return;
  }
  const [removed] = state.users.splice(idx, 1);
  revokeUserSessions(removed.id);
  await persistSessionsNow();
  const sync = await commitState({ deletedUserId: removed.id });
  res.json({
    ok: true,
    workspace: getScopedWorkspacePayload(req.session!.userId, req.session!.role),
    syncWarning: sync.ok ? undefined : sync.error,
  });
});

// ---------- Admin Settings & Social Links ----------

app.put('/api/admin/settings', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  await hydrateFromSupabaseIfConfigured(false);
  const state = getState();
  const appTitle = cleanText(req.body?.appTitle, 120);
  const currency = cleanText(req.body?.currency, 10);
  const social = (req.body?.socialLinks && typeof req.body.socialLinks === 'object'
    ? req.body.socialLinks
    : {}) as Record<string, unknown>;

  if (appTitle) state.settings.appTitle = appTitle;
  if (currency) state.settings.currency = currency;
  state.settings.socialLinks = {
    facebook: sanitizeSocialUrl(social.facebook),
    instagram: sanitizeSocialUrl(social.instagram),
    youtube: sanitizeSocialUrl(social.youtube),
    tiktok: sanitizeSocialUrl(social.tiktok),
    telegram: sanitizeSocialUrl(social.telegram),
    whatsapp: sanitizeSocialUrl(social.whatsapp, true),
    contactNote: cleanText(social.contactNote, 300) || state.settings.socialLinks.contactNote,
  };

  const sync = await commitState({ syncSettings: true });
  res.json({
    settings: state.settings,
    workspace: getScopedWorkspacePayload(req.session!.userId, req.session!.role),
    syncWarning: sync.ok ? undefined : sync.error,
  });
});

// ---------- Admin-Only Live In-App Updates ----------

function buildDefaultUpdateVersion(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `v${now.getFullYear()}.${pad(now.getMonth() + 1)}.${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`;
}

app.post('/api/admin/updates', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  await hydrateFromSupabaseIfConfigured(false);
  const title = cleanText(req.body?.title, 120);
  const notes = cleanText(req.body?.notes, 2000);
  const rawVersion = cleanText(req.body?.version, 32);
  const version = rawVersion || buildDefaultUpdateVersion();

  if (title.length < 2) {
    res.status(400).json({ error: 'يرجى إدخال عنوان واضح للتحديث.' });
    return;
  }
  if (notes.length < 3) {
    res.status(400).json({ error: 'يرجى كتابة تفاصيل التحديث أو المزايا الجديدة.' });
    return;
  }
  if (!/^[a-zA-Z0-9._\-\u0600-\u06FF ]{1,32}$/.test(version)) {
    res.status(400).json({ error: 'رقم الإصدار يحتوي على رموز غير مسموحة.' });
    return;
  }

  const state = getState();
  const latestUpdate = {
    version,
    title,
    notes,
    publishedAt: new Date().toISOString(),
    publishedBy: req.session!.fullName,
  };
  state.latestUpdate = latestUpdate;

  const sync = await commitState({ syncUpdate: true, eventType: 'app_update' });
  res.status(201).json({
    ok: true,
    latestUpdate,
    workspace: getScopedWorkspacePayload(req.session!.userId, req.session!.role),
    syncWarning: sync.ok ? undefined : sync.error,
  });
});

app.delete('/api/admin/updates', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  await hydrateFromSupabaseIfConfigured(false);
  const state = getState();
  state.latestUpdate = null;

  const sync = await commitState({ syncUpdate: true, eventType: 'app_update' });
  res.json({
    ok: true,
    workspace: getScopedWorkspacePayload(req.session!.userId, req.session!.role),
    syncWarning: sync.ok ? undefined : sync.error,
  });
});

// Admin-only manual Supabase sync & connectivity check (uses server-side secrets only)
app.post('/api/admin/supabase/sync', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  const result = await pushAllStateToSupabase();
  if (!result.ok) {
    res.status(502).json({
      ok: false,
      error: result.error ?? 'تعذّرت المزامنة مع Supabase.',
      cloudSync: getCloudSyncStatus(),
      workspace: getScopedWorkspacePayload(req.session!.userId, req.session!.role),
    });
    return;
  }
  res.json({
    ok: true,
    pushed: result.pushed,
    cloudSync: getCloudSyncStatus(),
    workspace: getScopedWorkspacePayload(req.session!.userId, req.session!.role),
  });
});

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'المسار غير موجود.' });
});

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err && typeof err === 'object' && 'type' in err && (err as { type?: string }).type === 'entity.parse.failed') {
    res.status(400).json({ error: 'صيغة البيانات المرسلة غير صالحة.' });
    return;
  }
  console.error('Unhandled server error:', err);
  if (!res.headersSent) {
    res.status(500).json({ error: 'حدث خطأ داخلي في الخادم.' });
  }
});

export default app;
