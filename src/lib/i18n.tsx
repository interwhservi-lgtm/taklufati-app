import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Languages } from 'lucide-react';
import type { MealSlotKey, UserRole } from '../types.ts';

export type Language = 'ar' | 'en';

const LANG_STORAGE_KEY = 'taklufati_lang';

function readInitialLanguage(): Language {
  if (typeof window === 'undefined') return 'ar';
  try {
    const saved = localStorage.getItem(LANG_STORAGE_KEY);
    return saved === 'en' ? 'en' : 'ar';
  } catch {
    return 'ar';
  }
}

interface LanguageContextValue {
  lang: Language;
  isRtl: boolean;
  setLang: (lang: Language) => void;
  toggleLang: () => void;
  tr: (ar: string, en: string) => string;
}

const LanguageContext = createContext<LanguageContextValue>({
  lang: 'ar',
  isRtl: true,
  setLang: () => {},
  toggleLang: () => {},
  tr: (ar) => ar,
});

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Language>(readInitialLanguage);

  const setLang = useCallback((next: Language) => {
    setLangState(next);
    try {
      localStorage.setItem(LANG_STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleLang = useCallback(() => {
    setLangState((prev) => {
      const next: Language = prev === 'ar' ? 'en' : 'ar';
      try {
        localStorage.setItem(LANG_STORAGE_KEY, next);
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.lang = lang;
    root.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }, [lang]);

  const tr = useCallback((ar: string, en: string) => (lang === 'en' ? en : ar), [lang]);

  return (
    <LanguageContext.Provider
      value={{ lang, isRtl: lang === 'ar', setLang, toggleLang, tr }}
    >
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  return useContext(LanguageContext);
}

interface LanguageToggleProps {
  compact?: boolean;
  className?: string;
}

export function LanguageToggle({ compact = false, className = '' }: LanguageToggleProps) {
  const { lang, toggleLang } = useLanguage();
  const nextLabel = lang === 'ar' ? 'Switch to English' : 'التبديل إلى العربية';
  const badge = lang === 'ar' ? 'EN' : 'AR';

  return (
    <button
      type="button"
      onClick={toggleLang}
      aria-label={nextLabel}
      title={nextLabel}
      className={`inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors shrink-0 ${
        compact ? 'px-2 py-1.5 min-w-[40px] min-h-[38px]' : 'px-2.5 py-1.5 min-h-[36px]'
      } ${className}`}
    >
      <Languages className="h-4 w-4 text-teal-700 dark:text-teal-400 shrink-0" />
      <span className="text-[11px] font-bold font-num leading-none">{badge}</span>
    </button>
  );
}

const ROLE_LABELS_EN: Record<UserRole, string> = {
  admin: 'App Admin',
  storekeeper: 'Storekeeper',
  head: 'Department Head',
};

const ROLE_LABELS_AR: Record<UserRole, string> = {
  admin: 'مدير التطبيق',
  storekeeper: 'أمين مخزني',
  head: 'رئيس مصلحة',
};

export function getRoleLabel(role: UserRole, lang: Language): string {
  return lang === 'en' ? ROLE_LABELS_EN[role] : ROLE_LABELS_AR[role];
}

const ROLE_DESCRIPTIONS_EN: Record<UserRole, string> = {
  admin: 'Full management of users, usernames, passwords, all reports, and contact settings.',
  storekeeper: 'Add daily meals, calculate cooked, reserved, and served meal costs, and edit/delete your own reports only.',
  head: 'Record, review, save, and print your unit daily, monthly, and annual reports.',
};

const ROLE_DESCRIPTIONS_AR: Record<UserRole, string> = {
  admin: 'إدارة كاملة للمستخدمين وأسماء الدخول وكلمات المرور وتعديل تقارير الجميع وإعدادات التواصل.',
  storekeeper: 'إضافة وجباته اليومية وحساب تكلفة الوجبة المطهية والمحجوزة والمقدمة وتعديل وحذف تقاريره الخاصة فقط.',
  head: 'تسجيل ومراجعة تقارير وحدته اليومية والشهرية والسنوية وحفظها وطباعتها.',
};

export function getRoleDescription(role: UserRole, lang: Language): string {
  return lang === 'en' ? ROLE_DESCRIPTIONS_EN[role] : ROLE_DESCRIPTIONS_AR[role];
}

const MEAL_LABELS_EN: Record<MealSlotKey, string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  dinner: 'Dinner',
};

const MEAL_LABELS_AR: Record<MealSlotKey, string> = {
  breakfast: 'فطور الصباح',
  lunch: 'وجبة الغداء',
  dinner: 'وجبة العشاء',
};

export function getMealSlotLabel(slot: MealSlotKey, lang: Language): string {
  return lang === 'en' ? MEAL_LABELS_EN[slot] : MEAL_LABELS_AR[slot];
}

export function getBrandName(lang: Language): string {
  return lang === 'en' ? 'Taklufati' : 'تكلفتي';
}

export function getDisplayAppTitle(rawTitle: string, lang: Language): string {
  const cleaned = rawTitle.trim();
  const isDefault =
    !cleaned ||
    cleaned === 'تكلفتي' ||
    cleaned.startsWith('تكلفتي —') ||
    cleaned.startsWith('تكلفتي -') ||
    cleaned.startsWith('تكلفتي-') ||
    cleaned.includes('حساب تكلفة الوجبات');
  if (lang === 'en') {
    if (isDefault || cleaned.startsWith('تكلفتي') || cleaned.startsWith('Taklufati —')) {
      return 'Taklufati';
    }
    return cleaned;
  }
  return isDefault ? 'تكلفتي' : cleaned;
}

export function getDisplayCurrency(currency: string, lang: Language): string {
  if (lang === 'en' && currency === 'د.ج') return 'DZD';
  return currency;
}

export function getDisplayContactNote(note: string, lang: Language): string {
  if (lang === 'en' && note.includes('Interwhservi') && note.includes('للاستفسارات')) {
    return 'For inquiries, technical support, or customization requests, reach out through our official Interwhservi channels.';
  }
  return note;
}
