import { CheckCircle2, RefreshCw, Sparkles, X } from 'lucide-react';
import type { AppReleaseUpdate } from '../types.ts';
import { formatDateTimeArabic } from '../lib/format.ts';
import { useLanguage } from '../lib/i18n.tsx';

export const SEEN_UPDATE_VERSION_KEY = 'taklufati_seen_update_version';

export function getSeenUpdateVersion(): string | null {
  try {
    return localStorage.getItem(SEEN_UPDATE_VERSION_KEY);
  } catch {
    return null;
  }
}

export function setSeenUpdateVersion(version: string): void {
  try {
    localStorage.setItem(SEEN_UPDATE_VERSION_KEY, version);
  } catch {
    // ignore storage errors
  }
}

export function splitUpdateNotes(notes: string): string[] {
  return notes
    .split(/\r?\n/)
    .map((line) => line.replace(/^[-•*\d.)\s]+/, '').trim())
    .filter((line) => line.length > 0);
}

interface AppUpdateBannerProps {
  latestUpdate: AppReleaseUpdate | null;
  hasSwUpdate: boolean;
  isNewAnnouncement: boolean;
  updating: boolean;
  onUpdateClick: () => void;
  onDismiss?: () => void;
}

export function AppUpdateBanner({
  latestUpdate,
  hasSwUpdate,
  isNewAnnouncement,
  updating,
  onUpdateClick,
  onDismiss,
}: AppUpdateBannerProps) {
  const { tr } = useLanguage();
  if (!hasSwUpdate && !isNewAnnouncement) return null;

  const titleText =
    latestUpdate && isNewAnnouncement
      ? tr(`تحديث جديد متاح: ${latestUpdate.title}`, `New update available: ${latestUpdate.title}`)
      : tr('يتوفر إصدار جديد من تطبيق تكلفتي', 'A new version of Taklufati is available');

  const subtitleText =
    hasSwUpdate && !isNewAnnouncement
      ? tr(
          'اضغط على زر التحديث لتفعيل النسخة الجديدة والاطلاع على التحسينات.',
          'Click Update to activate the new version and see improvements.',
        )
      : latestUpdate
        ? tr(
            `الإصدار ${latestUpdate.version} · اضغط على زر التحديث لعرض كل ما هو جديد في التطبيق.`,
            `Version ${latestUpdate.version} · Click Update to see what is new.`,
          )
        : tr('اضغط على زر التحديث لتطبيق آخر التعديلات.', 'Click Update to apply the latest changes.');

  return (
    <div
      role="status"
      aria-live="polite"
      className="no-print mb-5 rounded-xl border border-teal-200 dark:border-teal-800/80 bg-teal-50/95 dark:bg-teal-950/50 px-4 py-3.5 shadow-xs"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-teal-700 text-white">
            <Sparkles className="h-4.5 w-4.5" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-teal-950 dark:text-teal-100 leading-snug">
              {titleText}
            </p>
            <p className="mt-0.5 text-xs text-teal-800/90 dark:text-teal-200/80 leading-relaxed">
              {subtitleText}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
          <button
            type="button"
            onClick={onUpdateClick}
            disabled={updating}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-60 transition-colors whitespace-nowrap min-h-[38px]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${updating ? 'animate-spin' : ''}`} />
            <span>{updating ? tr('جارٍ التحديث...', 'Updating...') : tr('تحديث الآن', 'Update Now')}</span>
          </button>
          {onDismiss && !hasSwUpdate && (
            <button
              type="button"
              onClick={onDismiss}
              aria-label={tr('إخفاء الإشعار مؤقتاً', 'Dismiss notification temporarily')}
              className="rounded-lg p-2 text-teal-800/70 hover:bg-teal-100 hover:text-teal-950 dark:text-teal-300/70 dark:hover:bg-teal-900/60 dark:hover:text-teal-100 min-w-[36px] min-h-[36px] flex items-center justify-center"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

interface ChangelogModalProps {
  update: AppReleaseUpdate;
  hasSwUpdate: boolean;
  onApplySwUpdate: () => void;
  onClose: () => void;
}

export function ChangelogModal({
  update,
  hasSwUpdate,
  onApplySwUpdate,
  onClose,
}: ChangelogModalProps) {
  const { lang, tr } = useLanguage();
  const noteLines = splitUpdateNotes(update.notes);

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="changelog-modal-title"
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div className="flex items-start gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-700/10 text-teal-700 dark:bg-teal-400/15 dark:text-teal-300">
              <Sparkles className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-teal-700 dark:text-teal-400">
                {tr(`ما الجديد في هذا التحديث · ${update.version}`, `What's new · ${update.version}`)}
              </p>
              <h2
                id="changelog-modal-title"
                className="mt-0.5 font-display text-lg font-bold text-slate-900 dark:text-white leading-snug"
              >
                {update.title}
              </h2>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                {tr(
                  `نُشر في ${formatDateTimeArabic(update.publishedAt, lang)} · بواسطة ${update.publishedBy}`,
                  `Published ${formatDateTimeArabic(update.publishedAt, lang)} · by ${update.publishedBy}`,
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
            aria-label={tr('إغلاق', 'Close')}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className={`mt-4 max-h-72 overflow-y-auto space-y-2.5 ${lang === 'en' ? 'pr-1' : 'pl-1'}`}>
          {noteLines.length > 0 ? (
            noteLines.map((line, index) => (
              <div
                key={`${index}-${line.slice(0, 16)}`}
                className="flex items-start gap-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 px-3.5 py-2.5"
              >
                <CheckCircle2 className="h-4 w-4 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
                <p className="text-sm text-slate-800 dark:text-slate-100 leading-relaxed">{line}</p>
              </div>
            ))
          ) : (
            <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
              {update.notes}
            </p>
          )}
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 dark:border-slate-800 pt-4">
          {hasSwUpdate && (
            <button
              type="button"
              onClick={onApplySwUpdate}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-teal-700/30 bg-teal-50 dark:bg-teal-950/40 px-4 py-2 text-xs font-semibold text-teal-800 dark:text-teal-300 hover:bg-teal-100 dark:hover:bg-teal-900/50 min-h-[40px]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>{tr('إعادة تحميل لتفعيل النسخة الجديدة', 'Reload to activate new version')}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-teal-700 px-5 py-2 text-xs font-semibold text-white hover:bg-teal-800 min-h-[40px]"
          >
            {tr('حسناً', 'Got it')}
          </button>
        </div>
      </div>
    </div>
  );
}
