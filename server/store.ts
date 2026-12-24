import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AppReleaseUpdate,
  AppSettings,
  CloudSyncStatus,
  DailyReport,
  MealEntry,
  UserPublic,
  UserRole,
  WorkspacePayload,
} from '../src/types.ts';
import { computeMealEntry, computeReportTotals } from '../src/types.ts';

export interface StoredUser extends UserPublic {
  passwordHash: string;
  passwordSalt: string;
}

interface StoredState {
  version: number;
  updatedAt: string;
  settings: AppSettings;
  latestUpdate: AppReleaseUpdate | null;
  users: StoredUser[];
  reports: DailyReport[];
}

interface ActiveSession {
  userId: string;
  role: UserRole;
  fullName: string;
  username: string;
  unitName: string;
}

interface PersistedSessionEntry {
  userId: string;
  createdAt: string;
}

const IS_VERCEL = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
const DATA_DIR = IS_VERCEL
  ? path.join('/tmp', 'taklufati-data')
  : path.resolve(process.cwd(), 'data');
const STORE_FILE = path.join(DATA_DIR, 'reports-store-v2.json');
const SESSIONS_FILE = path.join(DATA_DIR, 'sessions-store.json');
const MAX_SESSIONS_PER_USER = 25;
const SUPABASE_REFRESH_TTL_MS = 5000;

let lastSyncedAt: string | null = null;
let lastSyncError: string | null = null;
let lastHydratedAt = 0;
let sessionsHydratedFromSupabase = false;

function getSupabaseCredentials(): { baseUrl: string; apiKey: string } | null {
  const rawUrl = (process.env.SUPABASE_URL ?? '').trim().replace(/\/+$/, '');
  const apiKey = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim();
  if (!rawUrl || !apiKey) return null;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    const host = parsed.hostname.toLowerCase();
    // Block cloud metadata and obvious non-Supabase local metadata addresses
    if (host === '169.254.169.254' || host === 'metadata.google.internal') return null;
    const cleanPath = parsed.pathname.replace(/\/rest\/v1\/?$/i, '').replace(/\/+$/, '');
    return { baseUrl: parsed.origin + cleanPath, apiKey };
  } catch {
    return null;
  }
}

export function isSupabaseConfigured(): boolean {
  return getSupabaseCredentials() !== null;
}

export function getCloudSyncStatus(): CloudSyncStatus {
  const configured = isSupabaseConfigured();
  if (!configured) {
    const missing: string[] = [];
    if (!(process.env.SUPABASE_URL ?? '').trim()) missing.push('SUPABASE_URL');
    if (!(process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim()) missing.push('SUPABASE_SERVICE_ROLE_KEY');
    return {
      configured: false,
      lastSyncedAt,
      lastError:
        missing.length > 0
          ? `المتغير غير مضبوط في process.env: ${missing.join('، ')}.`
          : 'قيمة SUPABASE_URL غير صالحة.',
    };
  }
  return {
    configured: true,
    lastSyncedAt,
    lastError: lastSyncError,
  };
}

export function getAdminPasscodeOverride(): string {
  return (process.env.ADMIN_PASSCODE ?? '').trim();
}

export function hashPassword(password: string, existingSalt?: string): { hash: string; salt: string } {
  const salt = existingSalt ?? crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash: derived, salt };
}

export function verifyPassword(password: string, expectedHash: string, salt: string): boolean {
  if (!password || !expectedHash || !salt) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHash, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function constantTimeEqualString(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function loadSessionsFromDisk(): Map<string, PersistedSessionEntry> {
  const map = new Map<string, PersistedSessionEntry>();
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    if (fs.existsSync(SESSIONS_FILE)) {
      const raw = fs.readFileSync(SESSIONS_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      if (parsed && typeof parsed === 'object') {
        for (const [tokenHash, entry] of Object.entries(parsed)) {
          if (!/^[a-f0-9]{64}$/i.test(tokenHash) || !entry || typeof entry !== 'object') continue;
          const rec = entry as Record<string, unknown>;
          const userId = typeof rec.userId === 'string' ? rec.userId.trim() : '';
          if (!userId) continue;
          map.set(tokenHash, {
            userId,
            createdAt:
              typeof rec.createdAt === 'string' && rec.createdAt
                ? rec.createdAt
                : new Date().toISOString(),
          });
        }
      }
    }
  } catch (err) {
    console.error('Failed to read sessions store file:', err);
  }
  return map;
}

const sessions = loadSessionsFromDisk();

function serializeSessions(): Record<string, PersistedSessionEntry> {
  const obj: Record<string, PersistedSessionEntry> = {};
  for (const [hash, entry] of sessions.entries()) {
    obj[hash] = entry;
  }
  return obj;
}

function writeSessionsToDisk(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmpFile = `${SESSIONS_FILE}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(serializeSessions(), null, 2), 'utf8');
    fs.renameSync(tmpFile, SESSIONS_FILE);
  } catch (err) {
    console.error('Failed to write sessions store file:', err);
  }
}

export async function persistSessionsNow(): Promise<void> {
  writeSessionsToDisk();
  if (!isSupabaseConfigured()) return;
  try {
    await supabaseRequest('app_settings?on_conflict=id', 'app_settings', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({
        id: 'active_sessions',
        app_title: 'sessions',
        currency: 'v1',
        social_links: serializeSessions(),
        updated_at: new Date().toISOString(),
      }),
    });
  } catch (err) {
    console.error('Failed to mirror sessions to Supabase:', err instanceof Error ? err.message : err);
  }
}

function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function pruneUserSessions(userId: string): void {
  const owned: Array<[string, PersistedSessionEntry]> = [];
  for (const [hash, entry] of sessions.entries()) {
    if (entry.userId === userId) owned.push([hash, entry]);
  }
  if (owned.length <= MAX_SESSIONS_PER_USER) return;
  owned.sort((a, b) => a[1].createdAt.localeCompare(b[1].createdAt));
  const removeCount = owned.length - MAX_SESSIONS_PER_USER;
  for (let i = 0; i < removeCount; i++) {
    sessions.delete(owned[i][0]);
  }
}

export function createSession(user: StoredUser): string {
  const rawToken = crypto.randomBytes(32).toString('hex');
  sessions.set(hashSessionToken(rawToken), {
    userId: user.id,
    createdAt: new Date().toISOString(),
  });
  pruneUserSessions(user.id);
  writeSessionsToDisk();
  return rawToken;
}

export function getSession(rawToken: string): ActiveSession | null {
  if (!rawToken) return null;
  const key = hashSessionToken(rawToken);
  const sess = sessions.get(key);
  if (!sess) return null;
  const latest = state.users.find((u) => u.id === sess.userId);
  if (!latest || !latest.active) {
    sessions.delete(key);
    writeSessionsToDisk();
    return null;
  }
  return {
    userId: latest.id,
    role: latest.role,
    fullName: latest.fullName,
    username: latest.username,
    unitName: latest.unitName,
  };
}

/**
 * Serverless-safe session resolver:
 * Ensures Supabase state is hydrated on cold starts and re-syncs once
 * if a valid session token was created on another Vercel instance.
 */
export async function resolveSession(rawToken: string): Promise<ActiveSession | null> {
  if (!rawToken) return null;
  await hydrateFromSupabaseIfConfigured(false);

  const key = hashSessionToken(rawToken);
  let sess = sessions.get(key);
  if (!sess && isSupabaseConfigured()) {
    await hydrateFromSupabaseIfConfigured(true);
    sess = sessions.get(key);
  }
  if (!sess) return null;

  let latest = state.users.find((u) => u.id === sess.userId);
  if (!latest && isSupabaseConfigured()) {
    await hydrateFromSupabaseIfConfigured(true);
    latest = state.users.find((u) => u.id === sess.userId);
  }
  if (!latest || !latest.active) {
    sessions.delete(key);
    await persistSessionsNow();
    return null;
  }
  return {
    userId: latest.id,
    role: latest.role,
    fullName: latest.fullName,
    username: latest.username,
    unitName: latest.unitName,
  };
}

export function revokeSession(rawToken: string): void {
  if (!rawToken) return;
  const key = hashSessionToken(rawToken);
  if (sessions.delete(key)) {
    writeSessionsToDisk();
  }
}

export function revokeUserSessions(userId: string): void {
  let removed = false;
  for (const [k, v] of sessions.entries()) {
    if (v.userId === userId) {
      sessions.delete(k);
      removed = true;
    }
  }
  if (removed) {
    writeSessionsToDisk();
  }
}

const DEFAULT_SOCIAL_LINKS = {
  facebook: 'https://facebook.com/Interwhservi',
  instagram: 'https://instagram.com/Interwhservi',
  youtube: 'https://youtube.com/@Interwhservi',
  tiktok: 'https://tiktok.com/@Interwhservi',
  telegram: 'https://t.me/Interwhservi',
  whatsapp: '',
  contactNote: 'للاستفسارات والدعم الفني أو طلب تعديلات على التطبيق، تواصل معنا عبر حسابات Interwhservi الرسمية.',
};

const DEFAULT_APP_TITLE = 'تكلفتي — حساب تكلفة الوجبات والتقارير';

function buildInitialState(): StoredState {
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    settings: {
      appTitle: DEFAULT_APP_TITLE,
      currency: 'د.ج',
      socialLinks: { ...DEFAULT_SOCIAL_LINKS },
    },
    latestUpdate: null,
    users: [],
    reports: [],
  };
}

function normalizeLatestUpdate(raw: unknown): AppReleaseUpdate | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const version = typeof obj.version === 'string' ? obj.version.trim().slice(0, 32) : '';
  const title = typeof obj.title === 'string' ? obj.title.trim().slice(0, 120) : '';
  const notes = typeof obj.notes === 'string' ? obj.notes.trim().slice(0, 2000) : '';
  if (!version || !title || !notes) return null;
  return {
    version,
    title,
    notes,
    publishedAt:
      typeof obj.publishedAt === 'string' && obj.publishedAt.trim()
        ? obj.publishedAt
        : new Date().toISOString(),
    publishedBy: typeof obj.publishedBy === 'string' ? obj.publishedBy.trim().slice(0, 80) : 'مدير التطبيق',
  };
}

function normalizeSettings(raw?: Partial<AppSettings> | null): AppSettings {
  const s = raw?.socialLinks;
  return {
    appTitle: raw?.appTitle && !raw.appTitle.startsWith('زاد') ? raw.appTitle : DEFAULT_APP_TITLE,
    currency: raw?.currency?.trim() || 'د.ج',
    socialLinks: {
      facebook: s?.facebook || DEFAULT_SOCIAL_LINKS.facebook,
      instagram: s?.instagram || DEFAULT_SOCIAL_LINKS.instagram,
      youtube: s?.youtube || DEFAULT_SOCIAL_LINKS.youtube,
      tiktok: s?.tiktok || DEFAULT_SOCIAL_LINKS.tiktok,
      telegram: s?.telegram || DEFAULT_SOCIAL_LINKS.telegram,
      whatsapp: s?.whatsapp ?? '',
      contactNote: s?.contactNote || DEFAULT_SOCIAL_LINKS.contactNote,
    },
  };
}

function loadStateFromDisk(): StoredState {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    if (fs.existsSync(STORE_FILE)) {
      const raw = fs.readFileSync(STORE_FILE, 'utf8');
      const parsed = JSON.parse(raw) as StoredState;
      if (parsed && Array.isArray(parsed.users) && Array.isArray(parsed.reports)) {
        parsed.settings = normalizeSettings(parsed.settings);
        parsed.latestUpdate = normalizeLatestUpdate(parsed.latestUpdate);
        parsed.reports = parsed.reports.map((r) => {
          const bf = parseMealJson(r.breakfast);
          const lu = parseMealJson(r.lunch);
          const dn = parseMealJson(r.dinner);
          const totals = computeReportTotals(bf, lu, dn);
          return {
            ...r,
            breakfast: bf,
            lunch: lu,
            dinner: dn,
            ...totals,
          };
        });
        return parsed;
      }
    }
  } catch (err) {
    console.error('Failed to read store file, initializing fresh state:', err);
  }
  const initial = buildInitialState();
  writeStateToDisk(initial);
  return initial;
}

function writeStateToDisk(nextState: StoredState): void {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmpFile = `${STORE_FILE}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(nextState, null, 2), 'utf8');
    fs.renameSync(tmpFile, STORE_FILE);
  } catch (err) {
    console.error('Failed to write store file:', err);
  }
}

let state: StoredState = loadStateFromDisk();

// ---------- Supabase REST Helpers ----------

function formatSupabaseError(status: number, bodyText: string, table: string): string {
  const lower = bodyText.toLowerCase();
  if (status === 401 || status === 403 || lower.includes('invalid api key') || lower.includes('jwt')) {
    return 'مفتاح SUPABASE_SERVICE_ROLE_KEY غير صالح أو مرفوض من Supabase.';
  }
  if (
    status === 404 ||
    lower.includes('pgrst205') ||
    lower.includes('42p01') ||
    lower.includes('could not find the table') ||
    lower.includes('does not exist')
  ) {
    return `الجدول ${table} غير موجود في Supabase. نفّذ محتوى الملف supabase/schema.sql داخل SQL Editor.`;
  }
  if (lower.includes('23505') || lower.includes('duplicate key')) {
    return 'يوجد سجل مكرر بنفس المعرف أو اسم المستخدم في Supabase.';
  }
  return `تعذّرت المزامنة مع جدول ${table} في Supabase (رمز ${status}).`;
}

async function supabaseRequest(
  pathAndQuery: string,
  table: string,
  init: RequestInit = {},
): Promise<Response> {
  const creds = getSupabaseCredentials();
  if (!creds) {
    throw new Error('لم يتم ضبط SUPABASE_URL و SUPABASE_SERVICE_ROLE_KEY في إعدادات الأسرار.');
  }

  const endpoint = new URL(`${creds.baseUrl}/rest/v1/${pathAndQuery}`);
  const headers = new Headers(init.headers);
  headers.set('apikey', creds.apiKey);
  // Send Authorization Bearer for legacy JWT service_role keys (eyJ...);
  // new Supabase secret keys (sb_secret_...) authenticate via the apikey header.
  if (creds.apiKey.startsWith('eyJ') || creds.apiKey.split('.').length === 3) {
    headers.set('Authorization', `Bearer ${creds.apiKey}`);
  }
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(endpoint.toString(), { ...init, headers });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    const friendly = formatSupabaseError(res.status, errText, table);
    console.error(`Supabase REST error [${table}] HTTP ${res.status}:`, errText.slice(0, 400));
    throw new Error(friendly);
  }
  return res;
}

function toUserRow(u: StoredUser) {
  return {
    id: u.id,
    full_name: u.fullName,
    username: u.username,
    role: u.role,
    unit_name: u.unitName,
    password_hash: u.passwordHash,
    password_salt: u.passwordSalt,
    active: u.active,
    created_at: u.createdAt,
    last_login_at: u.lastLoginAt,
  };
}

function fromUserRow(row: Record<string, unknown>): StoredUser | null {
  const id = typeof row.id === 'string' ? row.id : '';
  const username = typeof row.username === 'string' ? row.username.trim().toLowerCase() : '';
  const role = row.role;
  const passwordHash = typeof row.password_hash === 'string' ? row.password_hash : '';
  const passwordSalt = typeof row.password_salt === 'string' ? row.password_salt : '';
  if (!id || !username || !isValidRole(role) || !passwordHash || !passwordSalt) return null;
  return {
    id,
    fullName: typeof row.full_name === 'string' ? row.full_name : username,
    username,
    role,
    unitName: typeof row.unit_name === 'string' ? row.unit_name : 'الوحدة الرئيسية',
    active: row.active !== false,
    createdAt: typeof row.created_at === 'string' ? row.created_at : new Date().toISOString(),
    lastLoginAt: typeof row.last_login_at === 'string' ? row.last_login_at : null,
    passwordHash,
    passwordSalt,
  };
}

function toReportRow(r: DailyReport) {
  return {
    id: r.id,
    owner_id: r.ownerId,
    owner_name: r.ownerName,
    owner_username: r.ownerUsername,
    owner_role: r.ownerRole,
    unit_name: r.unitName,
    report_date: r.date,
    breakfast: r.breakfast,
    lunch: r.lunch,
    dinner: r.dinner,
    total_cooked: Math.round(r.totalCooked),
    total_served: Math.round(r.totalServed),
    total_students: Math.round(r.totalStudents),
    total_amount: Math.round(r.totalAmount * 100) / 100,
    avg_cost_per_student: Math.round(r.avgCostPerStudent * 100) / 100,
    notes: r.notes,
    created_at: r.createdAt,
    updated_at: r.updatedAt,
  };
}

function parseMealJson(raw: unknown): MealEntry {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return computeMealEntry({
    cookedMeals: Number(obj.cookedMeals ?? 0),
    servedMeals: Number(obj.servedMeals ?? 0),
    studentCount: Number(obj.studentCount ?? 0),
    amount: Number(obj.amount ?? 0),
    ingredients: typeof obj.ingredients === 'string' ? obj.ingredients : '',
  });
}

function fromReportRow(row: Record<string, unknown>): DailyReport | null {
  const id = typeof row.id === 'string' ? row.id : '';
  const ownerId = typeof row.owner_id === 'string' ? row.owner_id : '';
  const ownerRole = row.owner_role;
  const reportDate = typeof row.report_date === 'string' ? row.report_date.slice(0, 10) : '';
  if (!id || !ownerId || !isValidRole(ownerRole) || !reportDate) return null;
  const breakfast = parseMealJson(row.breakfast);
  const lunch = parseMealJson(row.lunch);
  const dinner = parseMealJson(row.dinner);
  const totals = computeReportTotals(breakfast, lunch, dinner);
  return {
    id,
    ownerId,
    ownerName: typeof row.owner_name === 'string' ? row.owner_name : '',
    ownerUsername: typeof row.owner_username === 'string' ? row.owner_username : '',
    ownerRole,
    unitName: typeof row.unit_name === 'string' ? row.unit_name : 'الوحدة الرئيسية',
    date: reportDate,
    breakfast,
    lunch,
    dinner,
    ...totals,
    notes: typeof row.notes === 'string' ? row.notes : '',
    createdAt: typeof row.created_at === 'string' ? row.created_at : new Date().toISOString(),
    updatedAt: typeof row.updated_at === 'string' ? row.updated_at : new Date().toISOString(),
  };
}

function toSettingsRow(settings: AppSettings, updatedAt: string) {
  return {
    id: 'default',
    app_title: settings.appTitle,
    currency: settings.currency,
    social_links: settings.socialLinks,
    updated_at: updatedAt,
  };
}

async function upsertUsersToSupabase(users: StoredUser[]): Promise<void> {
  if (users.length === 0) return;
  await supabaseRequest('app_users?on_conflict=id', 'app_users', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify(users.map(toUserRow)),
  });
}

async function upsertReportsToSupabase(reports: DailyReport[]): Promise<void> {
  if (reports.length === 0) return;
  await supabaseRequest('meal_reports?on_conflict=id', 'meal_reports', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify(reports.map(toReportRow)),
  });
}

async function upsertSettingsToSupabase(settings: AppSettings, updatedAt: string): Promise<void> {
  await supabaseRequest('app_settings?on_conflict=id', 'app_settings', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify(toSettingsRow(settings, updatedAt)),
  });
}

async function upsertLatestUpdateToSupabase(update: AppReleaseUpdate): Promise<void> {
  await supabaseRequest('app_settings?on_conflict=id', 'app_settings', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({
      id: 'latest_update',
      app_title: update.title,
      currency: update.version,
      social_links: update,
      updated_at: update.publishedAt,
    }),
  });
}

async function deleteLatestUpdateFromSupabase(): Promise<void> {
  await supabaseRequest('app_settings?id=eq.latest_update', 'app_settings', {
    method: 'DELETE',
  });
}

async function upsertSnapshotToSupabase(currentState: StoredState): Promise<void> {
  await supabaseRequest('zaad_workspace_state?on_conflict=id', 'zaad_workspace_state', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({
      id: 'meals_v2',
      version: currentState.version,
      payload: currentState,
      updated_at: currentState.updatedAt,
    }),
  });
}

export async function deleteReportFromSupabase(reportId: string): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured()) return { ok: true };
  try {
    await supabaseRequest(`meal_reports?id=eq.${encodeURIComponent(reportId)}`, 'meal_reports', {
      method: 'DELETE',
    });
    lastSyncedAt = new Date().toISOString();
    lastSyncError = null;
    return { ok: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'تعذّر حذف التقرير من Supabase.';
    lastSyncError = msg;
    return { ok: false, error: msg };
  }
}

export async function deleteUserFromSupabase(userId: string): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured()) return { ok: true };
  try {
    await supabaseRequest(`app_users?id=eq.${encodeURIComponent(userId)}`, 'app_users', {
      method: 'DELETE',
    });
    lastSyncedAt = new Date().toISOString();
    lastSyncError = null;
    return { ok: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'تعذّر حذف المستخدم من Supabase.';
    lastSyncError = msg;
    return { ok: false, error: msg };
  }
}

export interface CommitOptions {
  reportToUpsert?: DailyReport;
  reportsToUpsert?: DailyReport[];
  userToUpsert?: StoredUser;
  usersToUpsert?: StoredUser[];
  deletedReportIds?: string[];
  deletedUserId?: string;
  syncSettings?: boolean;
  syncUpdate?: boolean;
  eventType?: 'sync' | 'app_update';
  targetOwnerId?: string;
}

async function pushChangesToSupabase(
  currentState: StoredState,
  options?: CommitOptions,
): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured()) return { ok: true };
  try {
    const tasks: Array<Promise<unknown>> = [];

    const usersBatch = [
      ...(options?.userToUpsert ? [options.userToUpsert] : []),
      ...(options?.usersToUpsert ?? []),
    ];
    if (usersBatch.length > 0) {
      tasks.push(upsertUsersToSupabase(usersBatch));
    }

    const reportsBatch = [
      ...(options?.reportToUpsert ? [options.reportToUpsert] : []),
      ...(options?.reportsToUpsert ?? []),
    ];
    if (reportsBatch.length > 0) {
      tasks.push(upsertReportsToSupabase(reportsBatch));
    }

    if (options?.syncSettings) {
      tasks.push(upsertSettingsToSupabase(currentState.settings, currentState.updatedAt));
    }

    if (options?.syncUpdate) {
      if (currentState.latestUpdate) {
        tasks.push(upsertLatestUpdateToSupabase(currentState.latestUpdate));
      } else {
        tasks.push(deleteLatestUpdateFromSupabase());
      }
    }

    if (options?.deletedReportIds) {
      for (const id of options.deletedReportIds) {
        tasks.push(
          supabaseRequest(`meal_reports?id=eq.${encodeURIComponent(id)}`, 'meal_reports', {
            method: 'DELETE',
          }),
        );
      }
    }

    if (options?.deletedUserId) {
      tasks.push(
        supabaseRequest(`app_users?id=eq.${encodeURIComponent(options.deletedUserId)}`, 'app_users', {
          method: 'DELETE',
        }),
      );
    }

    tasks.push(upsertSnapshotToSupabase(currentState));

    await Promise.all(tasks);
    lastSyncedAt = new Date().toISOString();
    lastSyncError = null;
    lastHydratedAt = Date.now();
    return { ok: true };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'تعذّر حفظ التغييرات في Supabase.';
    lastSyncError = message;
    return { ok: false, error: message };
  }
}

export async function pushAllStateToSupabase(): Promise<{
  ok: boolean;
  error?: string;
  pushed: { users: number; reports: number };
}> {
  if (!isSupabaseConfigured()) {
    return {
      ok: false,
      error: 'لم يتم ضبط SUPABASE_URL و SUPABASE_SERVICE_ROLE_KEY في إعدادات الأسرار بعد.',
      pushed: { users: 0, reports: 0 },
    };
  }
  try {
    await upsertSettingsToSupabase(state.settings, state.updatedAt);
    if (state.latestUpdate) {
      await upsertLatestUpdateToSupabase(state.latestUpdate);
    } else {
      await deleteLatestUpdateFromSupabase();
    }
    await upsertUsersToSupabase(state.users);
    await upsertReportsToSupabase(state.reports);
    await upsertSnapshotToSupabase(state);
    lastSyncedAt = new Date().toISOString();
    lastSyncError = null;
    lastHydratedAt = Date.now();
    return {
      ok: true,
      pushed: { users: state.users.length, reports: state.reports.length },
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'تعذّرت مزامنة البيانات مع Supabase.';
    lastSyncError = msg;
    return {
      ok: false,
      error: msg,
      pushed: { users: 0, reports: 0 },
    };
  }
}

/**
 * Hydrates in-memory + disk state from Supabase relational tables first
 * (`app_users`, `meal_reports`, `app_settings`), falling back to `zaad_workspace_state`
 * when relational rows are not yet populated.
 */
export async function hydrateFromSupabaseIfConfigured(force = true): Promise<void> {
  if (!isSupabaseConfigured()) return;
  if (!force && Date.now() - lastHydratedAt < SUPABASE_REFRESH_TTL_MS) return;

  try {
    const shouldFetchSessions = force || !sessionsHydratedFromSupabase;
    const settingsQuery = shouldFetchSessions
      ? 'app_settings?id=in.(default,latest_update,active_sessions)&select=*'
      : 'app_settings?id=in.(default,latest_update)&select=*';
    const [usersRes, reportsRes, settingsRes, snapRes] = await Promise.all([
      supabaseRequest('app_users?select=*&order=created_at.asc', 'app_users'),
      supabaseRequest('meal_reports?select=*&order=report_date.desc,updated_at.desc', 'meal_reports'),
      supabaseRequest(settingsQuery, 'app_settings'),
      supabaseRequest('zaad_workspace_state?id=eq.meals_v2&select=payload,version,updated_at', 'zaad_workspace_state'),
    ]);

    const userRows = (await usersRes.json()) as Array<Record<string, unknown>>;
    const reportRows = (await reportsRes.json()) as Array<Record<string, unknown>>;
    const settingsRows = (await settingsRes.json()) as Array<Record<string, unknown>>;
    const snapRows = (await snapRes.json()) as Array<{
      payload?: StoredState;
      version?: number;
      updated_at?: string;
    }>;

    const remoteUsers = userRows.map(fromUserRow).filter((u): u is StoredUser => u !== null);
    const remoteReports = reportRows.map(fromReportRow).filter((r): r is DailyReport => r !== null);
    const remoteSettingsRow = settingsRows.find((r) => r.id === 'default');
    const remoteUpdateRow = settingsRows.find((r) => r.id === 'latest_update');
    const remoteSessionsRow = settingsRows.find((r) => r.id === 'active_sessions');
    if (shouldFetchSessions) {
      sessionsHydratedFromSupabase = true;
      if (remoteSessionsRow?.social_links && typeof remoteSessionsRow.social_links === 'object') {
        const nextSessions = new Map<string, PersistedSessionEntry>();
        for (const [tokenHash, entry] of Object.entries(
          remoteSessionsRow.social_links as Record<string, unknown>,
        )) {
          if (!/^[a-f0-9]{64}$/i.test(tokenHash) || !entry || typeof entry !== 'object') continue;
          const rec = entry as Record<string, unknown>;
          const userId = typeof rec.userId === 'string' ? rec.userId.trim() : '';
          if (!userId) continue;
          nextSessions.set(tokenHash, {
            userId,
            createdAt:
              typeof rec.createdAt === 'string' && rec.createdAt
                ? rec.createdAt
                : new Date().toISOString(),
          });
        }
        if (force) {
          sessions.clear();
          for (const [hash, entry] of nextSessions.entries()) {
            sessions.set(hash, entry);
          }
          writeSessionsToDisk();
        } else {
          let mergedAny = false;
          for (const [hash, entry] of nextSessions.entries()) {
            if (!sessions.has(hash)) {
              sessions.set(hash, entry);
              mergedAny = true;
            }
          }
          if (mergedAny) writeSessionsToDisk();
        }
      }
    }
    const snapPayload = snapRows[0]?.payload;
    const snapVersion = typeof snapRows[0]?.version === 'number' ? snapRows[0].version : 0;

    let changed = false;

    if (remoteUsers.length > 0) {
      state.users = remoteUsers;
      changed = true;
    } else if (snapPayload && Array.isArray(snapPayload.users) && snapPayload.users.length > 0) {
      state.users = snapPayload.users;
      changed = true;
      // Backfill relational app_users table automatically if snapshot already had users
      void upsertUsersToSupabase(state.users).catch(() => {});
    }

    if (remoteReports.length > 0) {
      state.reports = remoteReports;
      changed = true;
    } else if (
      reportRows.length === 0 &&
      snapPayload &&
      Array.isArray(snapPayload.reports) &&
      snapPayload.reports.length > 0
    ) {
      state.reports = snapPayload.reports;
      changed = true;
      void upsertReportsToSupabase(state.reports).catch(() => {});
    } else if (remoteUsers.length > 0 && reportRows.length === 0 && snapVersion >= state.version) {
      // Relational DB explicitly has users and zero reports
      state.reports = [];
      changed = true;
    }

    if (remoteSettingsRow) {
      state.settings = normalizeSettings({
        appTitle: typeof remoteSettingsRow.app_title === 'string' ? remoteSettingsRow.app_title : undefined,
        currency: typeof remoteSettingsRow.currency === 'string' ? remoteSettingsRow.currency : undefined,
        socialLinks: (remoteSettingsRow.social_links && typeof remoteSettingsRow.social_links === 'object'
          ? remoteSettingsRow.social_links
          : undefined) as AppSettings['socialLinks'] | undefined,
      });
      changed = true;
    } else if (snapPayload?.settings) {
      state.settings = normalizeSettings(snapPayload.settings);
      changed = true;
    }

    if (remoteUpdateRow) {
      const normalized = normalizeLatestUpdate(remoteUpdateRow.social_links);
      if (normalized) {
        state.latestUpdate = normalized;
        changed = true;
      }
    } else if (snapPayload && 'latestUpdate' in snapPayload && snapVersion >= state.version) {
      state.latestUpdate = normalizeLatestUpdate(snapPayload.latestUpdate);
      changed = true;
    }

    if (snapVersion > state.version) {
      state.version = snapVersion;
      if (snapRows[0]?.updated_at) state.updatedAt = snapRows[0].updated_at;
    }

    if (changed) {
      writeStateToDisk(state);
    }

    lastHydratedAt = Date.now();
    lastSyncedAt = new Date().toISOString();
    lastSyncError = null;
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'تعذّرت قراءة البيانات من Supabase.';
    lastSyncError = msg;
    lastHydratedAt = Date.now();
    console.error('Supabase hydration failed:', msg);
  }
}

export function getState(): StoredState {
  return state;
}

export function sanitizeUser(u: StoredUser): UserPublic {
  return {
    id: u.id,
    fullName: u.fullName,
    username: u.username,
    role: u.role,
    unitName: u.unitName,
    active: u.active,
    createdAt: u.createdAt,
    lastLoginAt: u.lastLoginAt,
  };
}

/**
 * Strict data isolation:
 * - Admin receives ALL users, ALL reports, and Supabase sync status.
 * - Non-admin (storekeeper / head) receives ONLY their own reports and NO user list.
 */
export function getScopedWorkspacePayload(userId: string, role: UserRole): WorkspacePayload {
  const isAdmin = role === 'admin';
  const reports = isAdmin
    ? state.reports
    : state.reports.filter((r) => r.ownerId === userId);
  const users = isAdmin ? state.users.map(sanitizeUser) : [];
  return {
    version: state.version,
    updatedAt: state.updatedAt,
    cloudProvider: isSupabaseConfigured() ? 'supabase' : 'local',
    ...(isAdmin ? { cloudSync: getCloudSyncStatus() } : {}),
    settings: state.settings,
    latestUpdate: state.latestUpdate ?? null,
    reports: [...reports].sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt.localeCompare(a.updatedAt)),
    users,
  };
}

export type BroadcastListener = (event: {
  type: 'sync' | 'app_update';
  version: number;
  updatedAt: string;
  targetOwnerId?: string;
}) => void;

const listeners = new Set<BroadcastListener>();

export function subscribeChanges(fn: BroadcastListener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export async function commitState(
  options?: CommitOptions,
): Promise<{ ok: boolean; error?: string }> {
  state.version += 1;
  state.updatedAt = new Date().toISOString();
  writeStateToDisk(state);

  const syncResult = await pushChangesToSupabase(state, options);

  const eventType = options?.eventType ?? 'sync';
  for (const listener of listeners) {
    listener({
      type: eventType,
      version: state.version,
      updatedAt: state.updatedAt,
      targetOwnerId: options?.targetOwnerId,
    });
  }

  return syncResult;
}

export function createUserRecord(input: {
  fullName: string;
  username: string;
  password: string;
  role: UserRole;
  unitName: string;
}): StoredUser {
  const { hash, salt } = hashPassword(input.password);
  const newUser: StoredUser = {
    id: crypto.randomUUID(),
    fullName: input.fullName,
    username: input.username.trim().toLowerCase(),
    role: input.role,
    unitName: input.unitName,
    active: true,
    createdAt: new Date().toISOString(),
    lastLoginAt: null,
    passwordHash: hash,
    passwordSalt: salt,
  };
  state.users.push(newUser);
  return newUser;
}

export function isValidRole(value: unknown): value is UserRole {
  return value === 'admin' || value === 'storekeeper' || value === 'head';
}

export function hasAdminClaimed(): boolean {
  return state.users.some((u) => u.role === 'admin' && u.active);
}
