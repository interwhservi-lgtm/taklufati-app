import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, Lock, Moon, ShieldCheck, Sun } from 'lucide-react';
import type { UserPublic, WorkspacePayload } from '../types.ts';
import { supabase } from '../lib/supabase.ts';
import { BrandLogo } from './BrandLogo.tsx';
import { LiveDateTime } from './LiveDateTime.tsx';

const AUTH_EMAIL_DOMAIN = 'taklufati.app';

function toAuthEmail(usernameOrEmail: string): string {
  const cleaned = usernameOrEmail.trim().toLowerCase();
  return cleaned.includes('@') ? cleaned : `${cleaned}@${AUTH_EMAIL_DOMAIN}`;
}

interface AuthScreenProps {
  needsSetup: boolean;
  appTitle: string;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onAuthenticated: (token: string, user: UserPublic, workspace: WorkspacePayload) => void;
}

const HERO_IMAGE = '/src/assets/images/modern_restaurant_hero_1797892395138.jpg';

export function AuthScreen({
  needsSetup,
  appTitle,
  darkMode,
  onToggleDarkMode,
  onAuthenticated,
}: AuthScreenProps) {
  const [mode, setMode] = useState<'setup' | 'login'>(needsSetup ? 'setup' : 'login');
  const [fullName, setFullName] = useState('');
  const [customTitle, setCustomTitle] = useState(appTitle || 'تكلفتي — حساب تكلفة الوجبات والتقارير');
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
    if (!showSplash) return;
    const timer = window.setTimeout(() => setShowSplash(false), 2450);
    return () => window.clearTimeout(timer);
  }, [showSplash]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const cleanUsername = username.trim().toLowerCase();
      const email = toAuthEmail(cleanUsername);

      if (mode === 'setup') {
        const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: {
              full_name: fullName.trim(),
              username: cleanUsername,
              role: 'admin',
              app_title: customTitle.trim(),
            },
          },
        });

        if (signUpError || !signUpData.user) {
          setError(signUpError?.message ?? 'تعذّر إنشاء حساب المدير.');
          return;
        }

        if (!signUpData.session) {
          setError('تم إنشاء الحساب. فعّل Auto Confirm User في Supabase أو أكّد البريد ثم سجّل الدخول.');
          setMode('login');
          return;
        }
      }

      const { data, error: authError } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (authError || !data.session || !data.user) {
        setError('اسم المستخدم أو كلمة المرور غير صحيحة.');
        return;
      }

      const meta = (data.user.user_metadata ?? {}) as Record<string, unknown>;
      const resolvedName =
        typeof meta.full_name === 'string' && meta.full_name.trim()
          ? meta.full_name.trim()
          : cleanUsername;
      const resolvedRole =
        meta.role === 'admin' || meta.role === 'storekeeper' || meta.role === 'supervisor'
          ? meta.role
          : 'admin';

      const userPublic = {
        id: data.user.id,
        username:
          typeof meta.username === 'string' && meta.username.trim()
            ? meta.username.trim()
            : cleanUsername,
        fullName: resolvedName,
        role: resolvedRole,
      } as UserPublic;

      const workspacePayload = {
        appTitle:
          typeof meta.app_title === 'string' && meta.app_title.trim()
            ? meta.app_title.trim()
            : customTitle.trim() || appTitle,
      } as WorkspacePayload;

      onAuthenticated(data.session.access_token, userPublic, workspacePayload);
    } catch {
      setError('تعذّر الاتصال بقاعدة المصادقة. تحقق من الشبكة ثم أعد المحاولة.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F8FA] dark:bg-slate-950 grid lg:grid-cols-12 items-stretch relative overflow-x-hidden">
      {showSplash && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#F7F8FA] dark:bg-slate-950 pointer-events-none animate-splash-backdrop"
          aria-hidden="true"
        >
          <div className="flex flex-col items-center gap-4 animate-splash-logo">
            <BrandLogo size={92} />
            <span className="font-display text-3xl sm:text-4xl font-bold text-slate-900 dark:text-white tracking-tight">
              تكلفتي
            </span>
          </div>
        </div>
      )}

      <div className="lg:col-span-6 flex flex-col justify-between px-6 py-8 sm:px-12 lg:px-16">
        <div className="space-y-2.5 animate-auth-rise" style={{ animationDelay: '1.75s' }}>
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <BrandLogo size={38} />
              <span className="font-display text-xl font-bold text-slate-900 dark:text-white whitespace-nowrap">
                تكلفتي
              </span>
            </div>
            <button
              type="button"
              onClick={onToggleDarkMode}
              aria-label={darkMode ? 'تفعيل الوضع النهاري' : 'تفعيل الوضع الليلي'}
              title={darkMode ? 'تفعيل الوضع النهاري' : 'تفعيل الوضع الليلي'}
              className="inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors min-w-[40px] min-h-[40px] shrink-0"
            >
              {darkMode ? <Sun className="h-4 w-4 text-amber-500" /> : <Moon className="h-4 w-4 text-slate-600" />}
            </button>
          </div>
          <LiveDateTime variant="compact" className="pt-2 border-t border-slate-200/70 dark:border-slate-800" />
        </div>

        <div className="my-auto py-10 w-full max-w-md mx-auto">
          <div className="animate-auth-rise" style={{ animationDelay: '1.9s' }}>
            <p className="text-xs font-medium text-teal-700 dark:text-teal-400">
              {mode === 'setup' ? 'التهيئة الأولى للتطبيق' : 'تسجيل الدخول الآمن'}
            </p>
            <h1 className="mt-2 font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white leading-snug text-balance">
              {mode === 'setup' ? 'إنشاء حساب مدير التطبيق' : 'الدخول إلى حسابك'}
            </h1>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              {mode === 'setup'
                ? 'أنشئ اسم المستخدم وكلمة المرور الخاصة بالمدير لإضافة أمناء المخازن ورؤساء المصالح ومتابعة تقاريرهم.'
                : 'أدخل اسم المستخدم وكلمة المرور المسجلة لك من قِبل مدير التطبيق.'}
            </p>
          </div>

          {!needsSetup && mode === 'setup' && (
            <button
              type="button"
              onClick={() => setMode('login')}
              className="mt-3 text-xs font-semibold text-teal-700 hover:underline dark:text-teal-400"
            >
              لديك حساب؟ العودة لتسجيل الدخول
            </button>
          )}

          <form onSubmit={(e) => void handleSubmit(e)} className="mt-7 space-y-4">
            {mode === 'setup' && (
              <div className="space-y-4 animate-auth-rise" style={{ animationDelay: '2.0s' }}>
                <div>
                  <label htmlFor="auth-fullname" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    الاسم الكامل للمدير
                  </label>
                  <input
                    id="auth-fullname"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="مثال: محمد لخضاري"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 min-h-[44px]"
                  />
                </div>
                <div>
                  <label htmlFor="auth-title" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    اسم التطبيق / المؤسسة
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
                اسم المستخدم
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
                كلمة المرور {mode === 'setup' && <span className="font-normal text-slate-400">(6 أحرف على الأقل)</span>}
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
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-10 pr-3.5 py-2.5 text-sm text-slate-900 dark:text-white text-left placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 min-h-[44px]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute inset-y-0 left-0 flex items-center px-3 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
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
                  ? 'جارٍ التحقق...'
                  : mode === 'setup'
                    ? 'إنشاء حساب المدير والدخول'
                    : 'تسجيل الدخول'}
              </span>
            </button>
          </form>
        </div>
      </div>

      <div
        className="hidden lg:block lg:col-span-6 relative bg-slate-900 overflow-hidden animate-auth-hero"
        style={{ animationDelay: '1.75s' }}
      >
        {!imgFailed ? (
          <img
            src={HERO_IMAGE}
            alt="قاعة مطعم حديثة ومرتبة"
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
            حساب دقيق لتكلفة الوجبات المقدمة ونصيب الطالب الواحد مع تقارير يومية وشهرية وسنوية
          </h2>
          <div className="mt-6 pt-5 border-t border-white/15 grid grid-cols-2 gap-6 max-w-lg text-xs">
            <div>
              <p className="text-white/60">خصوصية كاملة</p>
              <p className="mt-1 font-semibold text-white">حساب مستقل لكل موظف</p>
            </div>
            <div>
              <p className="text-white/60">مزامنة ذكية</p>
              <p className="mt-1 font-semibold text-white">حفظ تلقائي عند الاتصال</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
