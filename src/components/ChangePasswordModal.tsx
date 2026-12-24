import React, { useState } from 'react';
import { KeyRound, X } from 'lucide-react';
import { useLanguage } from '../lib/i18n.tsx';

interface ChangePasswordModalProps {
  username: string;
  authFetch: (url: string, init?: RequestInit) => Promise<Response>;
  onTokenRotated: (newToken: string) => void;
  onClose: () => void;
  onNotify: (msg: string, tone?: 'ok' | 'err') => void;
}

export function ChangePasswordModal({
  username,
  authFetch,
  onTokenRotated,
  onClose,
  onNotify,
}: ChangePasswordModalProps) {
  const { lang, tr } = useLanguage();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (newPassword.length < 6) {
      setError(
        tr(
          'كلمة المرور الجديدة يجب أن لا تقل عن 6 أحرف.',
          'New password must be at least 6 characters long.',
        ),
      );
      return;
    }
    if (newPassword !== confirmPassword) {
      setError(tr('كلمتا المرور غير متطابقتين.', 'Passwords do not match.'));
      return;
    }

    setSaving(true);
    try {
      const res = await authFetch('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = (await res.json()) as { error?: string; token?: string };
      if (!res.ok) {
        setError(data.error ?? tr('تعذّر تغيير كلمة المرور.', 'Failed to change password.'));
        return;
      }
      if (data.token) onTokenRotated(data.token);
      onNotify(tr('تم تغيير كلمة المرور بنجاح.', 'Password changed successfully.'), 'ok');
      onClose();
    } catch {
      setError(tr('تعذّر الاتصال بالخادم.', 'Could not connect to the server.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div className="flex items-center gap-2.5">
            <KeyRound className="h-5 w-5 text-teal-700 dark:text-teal-400 shrink-0" />
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {tr('تغيير كلمة المرور', 'Change Password')}
              </h2>
              <p className={`text-xs text-slate-500 dark:text-slate-400 font-num ${lang === 'en' ? 'text-left' : 'text-right'}`}>
                {username}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label={tr('إغلاق', 'Close')}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              {tr('كلمة المرور الحالية', 'Current Password')}
            </label>
            <input
              type="password"
              required
              dir="ltr"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-left min-h-[42px]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              {tr('كلمة المرور الجديدة (6 أحرف على الأقل)', 'New Password (at least 6 characters)')}
            </label>
            <input
              type="password"
              required
              minLength={6}
              dir="ltr"
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-left min-h-[42px]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              {tr('تأكيد كلمة المرور الجديدة', 'Confirm New Password')}
            </label>
            <input
              type="password"
              required
              minLength={6}
              dir="ltr"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-left min-h-[42px]"
            />
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs font-medium text-red-700 dark:text-red-300"
            >
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold min-h-[42px]"
            >
              {tr('إلغاء', 'Cancel')}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-teal-700 px-5 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-60 min-h-[42px]"
            >
              {saving ? tr('جارٍ التحديث...', 'Updating...') : tr('حفظ كلمة المرور', 'Save Password')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
