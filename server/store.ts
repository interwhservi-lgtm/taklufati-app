import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AppSettings,
  DailyReport,
  UserPublic,
  UserRole,
  WorkspacePayload,
} from '../src/types.ts';

export interface StoredUser extends UserPublic {
  passwordHash: string;
  passwordSalt: string;
}

interface StoredState {
  version: number;
  updatedAt: string;
  settings: AppSettings;
  users: StoredUser[];
  reports: DailyReport[];
}

interface ActiveSession {
  userId: string;
  role: UserRole;
  fullName: string;
  username: string;
  unitName: string;
  expiresAt: number;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_FILE = path.join(DATA_DIR, 'reports-store-v2.json');
const SESSION_TTL_MS = 24 * 60 * 60 * 1000;

const sessions = new Map<string, ActiveSession>();

export function isSupabaseConfigured(): boolean {
  const url = process.env.SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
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

function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function createSession(user: StoredUser): string {
  const rawToken = crypto.randomBytes(32).toString('hex');
  sessions.set(hashSessionToken(rawToken), {
    userId: user.id,
    role: user.role,
    fullName: user.fullName,
    username: user.username,
    unitName: user.unitName,
    expiresAt: Date.now() + SESSION_TTL_MS,
  });
  return rawToken;
}

export function getSession(rawToken: string): ActiveSession | null {
  if (!rawToken) return null;
  const key = hashSessionToken(rawToken);
  const sess = sessions.get(key);
  if (!sess) return null;
  if (Date.now() > sess.expiresAt) {
    sessions.delete(key);
    return null;
  }
  const latest = state.users.find((u) => u.id === sess.userId);
  if (!latest || !latest.active) {
    sessions.delete(key);
    return null;
  }
  sess.role = latest.role;
  sess.fullName = latest.fullName;
  sess.username = latest.username;
  sess.unitName = latest.unitName;
  return sess;
}

export function revokeSession(rawToken: string): void {
  if (rawToken) sessions.delete(hashSessionToken(rawToken));
}

export function revokeUserSessions(userId: string): void {
  for (const [k, v] of sessions.entries()) {
    if (v.userId === userId) sessions.delete(k);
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
    users: [],
    reports: [],
  };
}

function loadStateFromDisk(): StoredState {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    if (fs.existsSync(STORE_FILE)) {
      const raw = fs.readFileSync(STORE_FILE, 'utf8');
      const parsed = JSON.parse(raw) as StoredState;
      if (parsed && Array.isArray(parsed.users) && Array.isArray(parsed.reports)) {
        if (parsed.settings) {
          if (!parsed.settings.appTitle || parsed.settings.appTitle.startsWith('زاد')) {
            parsed.settings.appTitle = DEFAULT_APP_TITLE;
          }
          const s = parsed.settings.socialLinks;
          if (s) {
            if (!s.facebook) s.facebook = DEFAULT_SOCIAL_LINKS.facebook;
            if (!s.instagram) s.instagram = DEFAULT_SOCIAL_LINKS.instagram;
            if (!s.youtube) s.youtube = DEFAULT_SOCIAL_LINKS.youtube;
            if (!s.tiktok) s.tiktok = DEFAULT_SOCIAL_LINKS.tiktok;
            if (!s.telegram) s.telegram = DEFAULT_SOCIAL_LINKS.telegram;
          } else {
            parsed.settings.socialLinks = { ...DEFAULT_SOCIAL_LINKS };
          }
        }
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

async function pushToSupabaseIfConfigured(currentState: StoredState, singleReport?: DailyReport): Promise<void> {
  if (!isSupabaseConfigured()) return;
  const baseUrl = process.env.SUPABASE_URL!.replace(/\/+$/, '');
  const apiKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  try {
    const stateEndpoint = new URL(`${baseUrl}/rest/v1/zaad_workspace_state`);
    await fetch(stateEndpoint.toString(), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: apiKey,
        Authorization: `Bearer ${apiKey}`,
        Prefer: 'resolution=merge-duplicates,return=minimal',
      },
      body: JSON.stringify({
        id: 'meals_v2',
        version: currentState.version,
        payload: currentState,
        updated_at: currentState.updatedAt,
      }),
    });

    if (singleReport) {
      const reportEndpoint = new URL(`${baseUrl}/rest/v1/meal_reports`);
      await fetch(reportEndpoint.toString(), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: apiKey,
          Authorization: `Bearer ${apiKey}`,
          Prefer: 'resolution=merge-duplicates,return=minimal',
        },
        body: JSON.stringify({
          id: singleReport.id,
          owner_id: singleReport.ownerId,
          owner_name: singleReport.ownerName,
          owner_username: singleReport.ownerUsername,
          owner_role: singleReport.ownerRole,
          unit_name: singleReport.unitName,
          report_date: singleReport.date,
          breakfast: singleReport.breakfast,
          lunch: singleReport.lunch,
          dinner: singleReport.dinner,
          total_cooked: singleReport.totalCooked,
          total_served: singleReport.totalServed,
          total_students: singleReport.totalStudents,
          total_amount: singleReport.totalAmount,
          avg_cost_per_student: singleReport.avgCostPerStudent,
          notes: singleReport.notes,
          created_at: singleReport.createdAt,
          updated_at: singleReport.updatedAt,
        }),
      });
    }
  } catch (err) {
    console.error('Supabase sync push failed (local store intact):', err);
  }
}

export async function deleteReportFromSupabase(reportId: string): Promise<void> {
  if (!isSupabaseConfigured()) return;
  const baseUrl = process.env.SUPABASE_URL!.replace(/\/+$/, '');
  const apiKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  try {
    const endpoint = new URL(`${baseUrl}/rest/v1/meal_reports?id=eq.${encodeURIComponent(reportId)}`);
    await fetch(endpoint.toString(), {
      method: 'DELETE',
      headers: {
        apikey: apiKey,
        Authorization: `Bearer ${apiKey}`,
      },
    });
  } catch (err) {
    console.error('Supabase report delete failed:', err);
  }
}

export async function hydrateFromSupabaseIfConfigured(): Promise<void> {
  if (!isSupabaseConfigured()) return;
  const baseUrl = process.env.SUPABASE_URL!.replace(/\/+$/, '');
  const apiKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  try {
    const endpoint = new URL(`${baseUrl}/rest/v1/zaad_workspace_state?id=eq.meals_v2&select=payload,version`);
    const res = await fetch(endpoint.toString(), {
      headers: {
        apikey: apiKey,
        Authorization: `Bearer ${apiKey}`,
      },
    });
    if (!res.ok) return;
    const rows = (await res.json()) as Array<{ payload?: StoredState; version?: number }>;
    const remote = rows[0]?.payload;
    if (remote && typeof rows[0]?.version === 'number' && rows[0].version >= state.version) {
      state = remote;
      writeStateToDisk(state);
    }
  } catch (err) {
    console.error('Supabase hydration skipped:', err);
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
 * - Admin receives ALL users and ALL reports.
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
    settings: state.settings,
    reports: [...reports].sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt.localeCompare(a.updatedAt)),
    users,
  };
}

export type BroadcastListener = (event: {
  version: number;
  updatedAt: string;
  targetOwnerId?: string;
}) => void;

const listeners = new Set<BroadcastListener>();

export function subscribeChanges(fn: BroadcastListener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function commitState(options?: { reportToUpsert?: DailyReport; targetOwnerId?: string }): void {
  state.version += 1;
  state.updatedAt = new Date().toISOString();
  writeStateToDisk(state);
  void pushToSupabaseIfConfigured(state, options?.reportToUpsert);
  for (const listener of listeners) {
    listener({
      version: state.version,
      updatedAt: state.updatedAt,
      targetOwnerId: options?.targetOwnerId,
    });
  }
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
