import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, Lock, Moon, ShieldCheck, Sun } from 'lucide-react';
import type { SocialLinks, UserPublic, WorkspacePayload } from '../types.ts';
import { BrandLogo } from './BrandLogo.tsx';
import { ContactFooterIcons } from './ContactFooterIcons.tsx';
import { LiveDateTime } from './LiveDateTime.tsx';
import { LanguageToggle, getBrandName, useLanguage } from '../lib/i18n.tsx';

interface AuthScreenProps {
  needsSetup: boolean;
  appTitle: string;
  socialLinks?: SocialLinks | null;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onAuthenticated: (token: string, user: UserPublic, workspace: WorkspacePayload) => void;
}

const HERO_IMAGE = '/src/assets/images/modern_restaurant_hero_1797892395138.jpg';

export function AuthScreen({
  needsSetup,
  appTitle,
  socialLinks,
  darkMode,
  onToggleDarkMode,
  onAuthenticated,
}: AuthScreenProps) {
  const { lang, tr } = useLanguage();
  const brandName = getBrandName(lang);
  const [mode, setMode] = useState<'setup' | 'login'>(needsSetup ? 'setup' : 'login');
  const [fullName, setFullName] = useState('');
  const [customTitle, setCustomTitle] = useState(
    !appTitle || appTitle.startsWith('تكلفتي —') || appTitle.includes('حساب تكلفة الوجبات')
      ? 'تكلفتي'
      : appTitle,
  );
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const [showSplash, setShowSplash] = useState(() => {
    if (typeof window === 'undefined') return false;
    return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    setMode(needsSetup ? 'setup' : 'login');
  }, [needsSetup]);

  useEffect(() => {
    if (!showSplash) return;
    const timer = window.setTimeout(() => setShowSplash(false), 2450);
    return () => window.clearTimeout(timer);
  }, [showSplash]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const endpoint = mode === 'setup' ? '/api/auth/setup' : '/api/auth/login';
      const body =
        mode === 'setup'
          ? { fullName, username, password, appTitle: customTitle }
          : { username, password };

      const res = await fetch(endpoint, {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'taklufati-spa',
        },
        body: JSON.stringify(body),
      });
      const contentType = res.headers.get('content-type') ?? '';
      if (!contentType.includes('application/json')) {
        setError(
          tr(
            'واجهة الخادم (/api) غير متاحة حالياً. تأكد من تشغيل الخادم بشكل صحيح وإعداد متغيرات البيئة.',
            'The API endpoint (/api) is not reachable right now. Ensure the server is running and environment variables are configured.',
          ),
        );
        return;
      }
      const data = (await res.json()) as {
        error?: string;
        token?: string;
        user?: UserPublic;
        workspace?: WorkspacePayload;
      };
      if (!res.ok || !data.token || !data.user || !data.workspace) {
        setError(
          data.error ??
            tr(
              'تعذّر إتمام الطلب، يرجى المحاولة مجدداً.',
              'Could not complete the request. Please try again.',
            ),
        );
        return;
      }
      onAuthenticated(data.token, data.user, data.workspace);
    } catch {
      setError(
        tr(
          'تعذّر الاتصال بالخادم. تحقق من الشبكة ثم أعد المحاولة.',
          'Unable to reach the server. Check your connection and try again.',
        ),
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[100dvh] w-full max-w-full bg-[#F7F8FA] dark:bg-slate-950 grid lg:grid-cols-12 items-stretch relative overflow-x-clip">
      {showSplash && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#F7F8FA] dark:bg-slate-950 pointer-events-none animate-splash-backdrop"
          aria-hidden="true"
        >
          <div className="flex flex-col items-center gap-4 animate-splash-logo">
            <BrandLogo size={92} />
            <span className="font-display text-3xl sm:text-4xl font-bold text-slate-900 dark:text-white tracking-tight">
              {brandName}
            </span>
          </div>
        </div>
      )}

      <div className="lg:col-span-6 flex flex-col justify-between px-4 py-6 sm:px-10 sm:py-8 lg:px-16 min-w-0">
        <div className="space-y-2.5 animate-auth-rise" style={{ animationDelay: '1.75s' }}>
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <BrandLogo size={38} />
              <span className="font-display text-xl font-bold text-slate-900 dark:text-white whitespace-nowrap">
                {brandName}
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <LanguageToggle compact />
              <button
                type="button"
                onClick={onToggleDarkMode}
                aria-label={
                  darkMode
                    ? tr('تفعيل الوضع النهاري', 'Enable light mode')
                    : tr('تفعيل الوضع الليلي', 'Enable dark mode')
                }
                title={
                  darkMode
                    ? tr('تفعيل الوضع النهاري', 'Enable light mode')
                    : tr('تفعيل الوضع الليلي', 'Enable dark mode')
                }
                className="inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors min-w-[40px] min-h-[40px] shrink-0"
              >
                {darkMode ? <Sun className="h-4 w-4 text-amber-500" /> : <Moon className="h-4 w-4 text-slate-600" />}
              </button>
            </div>
          </div>
          <LiveDateTime variant="compact" className="pt-2 border-t border-slate-200/70 dark:border-slate-800" />
        </div>

        <div className="my-auto py-10 w-full max-w-md mx-auto">
          <div className="animate-auth-rise" style={{ animationDelay: '1.9s' }}>
            <p className="text-xs font-medium text-teal-700 dark:text-teal-400">
              {mode === 'setup'
                ? tr('التهيئة الأولى للتطبيق', 'Initial App Setup')
                : tr('تسجيل الدخول الآمن', 'Secure Sign In')}
            </p>
            <h1 className="mt-2 font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white leading-snug text-balance">
              {mode === 'setup'
                ? tr('إنشاء حساب مدير التطبيق', 'Create Admin Account')
                : tr('الدخول إلى حسابك', 'Sign in to your account')}
            </h1>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              {mode === 'setup'
                ? tr(
                    'أنشئ اسم المستخدم وكلمة المرور الخاصة بالمدير لإضافة أمناء المخازن ورؤساء المصالح ومتابعة تقاريرهم.',
                    'Set up the admin username and password to add storekeepers and department heads and manage their reports.',
                  )
                : tr(
                    'أدخل اسم المستخدم وكلمة المرور المسجلة لك من قِبل مدير التطبيق.',
                    'Enter the username and password assigned to you by the app administrator.',
                  )}
            </p>
          </div>

          {!needsSetup && mode === 'setup' && (
            <button
              type="button"
              onClick={() => setMode('login')}
              className="mt-3 text-xs font-semibold text-teal-700 hover:underline dark:text-teal-400"
            >
              {tr('لديك حساب؟ العودة لتسجيل الدخول', 'Already have an account? Back to sign in')}
            </button>
          )}

          <form onSubmit={(e) => void handleSubmit(e)} className="mt-7 space-y-4">
            {mode === 'setup' && (
              <div className="space-y-4 animate-auth-rise" style={{ animationDelay: '2.0s' }}>
                <div>
                  <label htmlFor="auth-fullname" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    {tr('الاسم الكامل للمدير', 'Admin Full Name')}
                  </label>
                  <input
                    id="auth-fullname"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder={tr('مثال: محمد لخضاري', 'e.g., Alex Morgan')}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 min-h-[44px]"
                  />
                </div>
                <div>
                  <label htmlFor="auth-title" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    {tr('اسم التطبيق / المؤسسة', 'App / Organization Name')}
                  </label>
                  <input
                    id="auth-title"
                    type="text"
                    required
                    value={customTitle}
                    onChange={(e) => setCustomTitle(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 min-h-[44px]"
                  />
                </div>
              </div>
            )}

            <div className="animate-auth-rise" style={{ animationDelay: '2.1s' }}>
              <label htmlFor="auth-username" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                {tr('اسم المستخدم', 'Username')}
              </label>
              <input
                id="auth-username"
                type="text"
                required
                dir="ltr"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="admin"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white text-left placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 min-h-[44px]"
              />
            </div>

            <div className="animate-auth-rise" style={{ animationDelay: '2.25s' }}>
              <label htmlFor="auth-password" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                {tr('كلمة المرور', 'Password')}{' '}
                {mode === 'setup' && (
                  <span className="font-normal text-slate-400">
                    {tr('(6 أحرف على الأقل)', '(at least 6 characters)')}
                  </span>
                )}
              </label>
              <div className="relative">
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={mode === 'setup' ? 6 : 1}
                  dir="ltr"
                  autoComplete={mode === 'setup' ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className={`w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 py-2.5 text-sm text-slate-900 dark:text-white text-left placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 min-h-[44px] ${
                    lang === 'en' ? 'pl-3.5 pr-10' : 'pl-10 pr-3.5'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className={`absolute inset-y-0 flex items-center px-3 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 ${
                    lang === 'en' ? 'right-0' : 'left-0'
                  }`}
                  aria-label={
                    showPassword
                      ? tr('إخفاء كلمة المرور', 'Hide password')
                      : tr('إظهار كلمة المرور', 'Show password')
                  }
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:text-red-300"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              style={{ animationDelay: '2.4s' }}
              className="animate-auth-rise w-full inline-flex items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-3 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60 transition-colors min-h-[46px]"
            >
              {mode === 'setup' ? <ShieldCheck className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
              <span>
                {submitting
                  ? tr('جارٍ التحقق...', 'Verifying...')
                  : mode === 'setup'
                    ? tr('إنشاء حساب المدير والدخول', 'Create Admin Account & Sign In')
                    : tr('تسجيل الدخول', 'Sign In')}
              </span>
            </button>
          </form>

        </div>

        {mode === 'login' && socialLinks && (
          <div className="animate-auth-rise" style={{ animationDelay: '2.5s' }}>
            <ContactFooterIcons socialLinks={socialLinks} variant="auth" />
          </div>
        )}
      </div>

      <div
        className="hidden lg:block lg:col-span-6 relative bg-slate-900 overflow-hidden animate-auth-hero"
        style={{ animationDelay: '1.75s' }}
      >
        {!imgFailed ? (
          <img
            src={HERO_IMAGE}
            alt={tr('قاعة مطعم حديثة ومرتبة', 'Modern dining hall')}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="h-full w-full bg-gradient-to-br from-teal-900 via-slate-900 to-slate-950" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/35 to-slate-950/15" />
        <div className="absolute bottom-0 inset-x-0 p-12 text-white">
          <h2 className="font-display text-3xl font-bold leading-snug max-w-lg text-balance">
            {tr(
              'حساب دقيق لتكلفة الوجبات المطهية والمحجوزة والمقدمة مع تقارير يومية وشهرية وسنوية',
              'Accurate cost tracking for cooked, reserved, and served meals with daily, monthly, and annual reports',
            )}
          </h2>
          <div className="mt-6 pt-5 border-t border-white/15 grid grid-cols-2 gap-6 max-w-lg text-xs">
            <div>
              <p className="text-white/60">{tr('خصوصية كاملة', 'Full Privacy')}</p>
              <p className="mt-1 font-semibold text-white">
                {tr('حساب مستقل لكل موظف', 'Isolated account per staff member')}
              </p>
            </div>
            <div>
              <p className="text-white/60">{tr('مزامنة ذكية', 'Smart Sync')}</p>
              <p className="mt-1 font-semibold text-white">
                {tr('حفظ تلقائي عند الاتصال', 'Automatic cloud sync when online')}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
