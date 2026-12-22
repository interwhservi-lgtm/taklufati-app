export type UserRole = 'admin' | 'storekeeper' | 'head';

export interface UserPublic {
  id: string;
  fullName: string;
  username: string;
  role: UserRole;
  unitName: string;
  active: boolean;
  createdAt: string;
  lastLoginAt: string | null;
}

export interface MealEntry {
  cookedMeals: number;
  servedMeals: number;
  studentCount: number;
  amount: number;
  costPerStudent: number;
}

export interface DailyReport {
  id: string;
  ownerId: string;
  ownerName: string;
  ownerUsername: string;
  ownerRole: UserRole;
  unitName: string;
  date: string; // YYYY-MM-DD
  breakfast: MealEntry;
  lunch: MealEntry;
  dinner: MealEntry;
  totalCooked: number;
  totalServed: number;
  totalStudents: number;
  totalAmount: number;
  avgCostPerStudent: number;
  notes: string;
  updatedAt: string;
  createdAt: string;
}

export interface SocialLinks {
  facebook: string;
  instagram: string;
  youtube: string;
  tiktok: string;
  telegram: string;
  whatsapp: string;
  contactNote: string;
}

export interface AppSettings {
  appTitle: string;
  currency: string;
  socialLinks: SocialLinks;
}

export interface CloudSyncStatus {
  configured: boolean;
  lastSyncedAt: string | null;
  lastError: string | null;
}

export interface AppReleaseUpdate {
  version: string;
  title: string;
  notes: string;
  publishedAt: string;
  publishedBy: string;
}

export interface WorkspacePayload {
  version: number;
  updatedAt: string;
  cloudProvider: 'supabase' | 'local';
  cloudSync?: CloudSyncStatus; // Admin-only diagnostics
  settings: AppSettings;
  latestUpdate?: AppReleaseUpdate | null; // Visible to all authenticated users
  reports: DailyReport[];
  users: UserPublic[]; // Empty array for non-admin users (admin-only!)
}

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'مدير التطبيق',
  storekeeper: 'أمين مخزني',
  head: 'رئيس مصلحة',
};

export const ROLE_DESCRIPTIONS: Record<UserRole, string> = {
  admin: 'إدارة كاملة للمستخدمين وأسماء الدخول وكلمات المرور وتعديل تقارير الجميع وإعدادات التواصل.',
  storekeeper: 'إضافة وجباته اليومية وحساب تكلفة الطالب الواحد وتعديل وحذف تقاريره الخاصة فقط.',
  head: 'تسجيل ومراجعة تقارير وحدته اليومية والشهرية والسنوية وحفظها وطباعتها.',
};

export type MealSlotKey = 'breakfast' | 'lunch' | 'dinner';

export const MEAL_SLOT_LABELS: Record<MealSlotKey, string> = {
  breakfast: 'فطور الصباح',
  lunch: 'وجبة الغداء',
  dinner: 'وجبة العشاء',
};

export function createEmptyMealEntry(): MealEntry {
  return {
    cookedMeals: 0,
    servedMeals: 0,
    studentCount: 0,
    amount: 0,
    costPerStudent: 0,
  };
}

export function computeMealEntry(raw: {
  cookedMeals: number;
  servedMeals: number;
  studentCount: number;
  amount: number;
}): MealEntry {
  const cookedMeals = Math.max(0, Math.round(Number.isFinite(raw.cookedMeals) ? raw.cookedMeals : 0));
  const servedMeals = Math.max(0, Math.round(Number.isFinite(raw.servedMeals) ? raw.servedMeals : 0));
  const studentCount = Math.max(0, Math.round(Number.isFinite(raw.studentCount) ? raw.studentCount : 0));
  const amount = Math.max(0, Math.round((Number.isFinite(raw.amount) ? raw.amount : 0) * 100) / 100);
  const costPerStudent = studentCount > 0 ? Math.round((amount / studentCount) * 100) / 100 : 0;
  return { cookedMeals, servedMeals, studentCount, amount, costPerStudent };
}

export function computeReportTotals(
  breakfast: MealEntry,
  lunch: MealEntry,
  dinner: MealEntry,
) {
  const totalCooked = breakfast.cookedMeals + lunch.cookedMeals + dinner.cookedMeals;
  const totalServed = breakfast.servedMeals + lunch.servedMeals + dinner.servedMeals;
  const totalStudents = breakfast.studentCount + lunch.studentCount + dinner.studentCount;
  const totalAmount = Math.round((breakfast.amount + lunch.amount + dinner.amount) * 100) / 100;
  const avgCostPerStudent =
    totalStudents > 0 ? Math.round((totalAmount / totalStudents) * 100) / 100 : 0;
  return { totalCooked, totalServed, totalStudents, totalAmount, avgCostPerStudent };
}

export function isSafeHttpUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function normalizeWhatsAppUrl(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (isSafeHttpUrl(trimmed)) return trimmed;
  const digits = trimmed.replace(/[^\d]/g, '');
  if (digits.length >= 8) return `https://wa.me/${digits}`;
  return '';
}
