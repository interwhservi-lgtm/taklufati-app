import { ExternalLink } from 'lucide-react';
import { isSafeHttpUrl, normalizeWhatsAppUrl, type SocialLinks } from '../types.ts';
import { getDisplayContactNote, useLanguage } from '../lib/i18n.tsx';

interface ContactViewProps {
  appTitle: string;
  socialLinks: SocialLinks;
  isAdmin: boolean;
  onOpenAdminSettings?: () => void;
}

interface SocialItem {
  key: keyof Omit<SocialLinks, 'contactNote'>;
  name: string;
  subtitle: string;
  href: string;
  accent: string;
  icon: React.ReactNode;
}

export function ContactView({
  appTitle,
  socialLinks,
  isAdmin,
  onOpenAdminSettings,
}: ContactViewProps) {
  const { lang, tr } = useLanguage();

  const platforms: SocialItem[] = [
    {
      key: 'facebook',
      name: tr('فيسبوك', 'Facebook'),
      subtitle: tr('صفحتنا الرسمية على Facebook', 'Our official Facebook page'),
      href: isSafeHttpUrl(socialLinks.facebook) ? socialLinks.facebook : '',
      accent: 'text-[#1877F2]',
      icon: (
        <svg viewBox="0 0 24 24" className="h-6 w-6 fill-current" aria-hidden="true">
          <path d="M13.5 22v-8h2.7l.4-3h-3.1V9.1c0-.87.24-1.46 1.5-1.46H16.7V4.9c-.3-.04-1.33-.13-2.53-.13-2.5 0-4.22 1.53-4.22 4.33V11H7.1v3h2.85v8h3.55z" />
        </svg>
      ),
    },
    {
      key: 'instagram',
      name: tr('إنستغرام', 'Instagram'),
      subtitle: tr('تابعنا على Instagram', 'Follow us on Instagram'),
      href: isSafeHttpUrl(socialLinks.instagram) ? socialLinks.instagram : '',
      accent: 'text-[#E1306C]',
      icon: (
        <svg viewBox="0 0 24 24" className="h-6 w-6 fill-none stroke-current" strokeWidth="2" aria-hidden="true">
          <rect x="3" y="3" width="18" height="18" rx="5" />
          <circle cx="12" cy="12" r="4" />
          <circle cx="17.5" cy="6.5" r="1" className="fill-current stroke-none" />
        </svg>
      ),
    },
    {
      key: 'youtube',
      name: tr('يوتيوب', 'YouTube'),
      subtitle: tr('شروحات وفيديوهات على YouTube', 'Guides and videos on YouTube'),
      href: isSafeHttpUrl(socialLinks.youtube) ? socialLinks.youtube : '',
      accent: 'text-[#FF0000]',
      icon: (
        <svg viewBox="0 0 24 24" className="h-6 w-6 fill-current" aria-hidden="true">
          <path d="M21.6 7.2a2.5 2.5 0 0 0-1.76-1.77C18.28 5 12 5 12 5s-6.28 0-7.84.43A2.5 2.5 0 0 0 2.4 7.2 26 26 0 0 0 2 12a26 26 0 0 0 .4 4.8 2.5 2.5 0 0 0 1.76 1.77C5.72 19 12 19 12 19s6.28 0 7.84-.43a2.5 2.5 0 0 0 1.76-1.77A26 26 0 0 0 22 12a26 26 0 0 0-.4-4.8zM10 15V9l5.2 3L10 15z" />
        </svg>
      ),
    },
    {
      key: 'tiktok',
      name: tr('تيك توك', 'TikTok'),
      subtitle: tr('مقاطع سريعة على TikTok', 'Short clips on TikTok'),
      href: isSafeHttpUrl(socialLinks.tiktok) ? socialLinks.tiktok : '',
      accent: 'text-slate-900 dark:text-white',
      icon: (
        <svg viewBox="0 0 24 24" className="h-6 w-6 fill-current" aria-hidden="true">
          <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64c.29 0 .58.04.86.12V9.4a6.34 6.34 0 0 0-.86-.06A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1.04-.1z" />
        </svg>
      ),
    },
    {
      key: 'telegram',
      name: tr('تيليغرام', 'Telegram'),
      subtitle: tr('تواصل مباشر أو قناة Telegram', 'Direct message or Telegram channel'),
      href: isSafeHttpUrl(socialLinks.telegram) ? socialLinks.telegram : '',
      accent: 'text-[#229ED9]',
      icon: (
        <svg viewBox="0 0 24 24" className="h-6 w-6 fill-current" aria-hidden="true">
          <path d="M21.4 4.6a1 1 0 0 0-1.05-.16L3.6 11.2a1 1 0 0 0 .06 1.88l4.4 1.46 1.7 5.23a.9.9 0 0 0 1.52.35l2.5-2.55 4.44 3.25a1 1 0 0 0 1.56-.59l2.9-14.5a1 1 0 0 0-.28-1.13zM9.6 13.7l8.2-5.15-6.5 6.4-.26 2.8-1.44-4.05z" />
        </svg>
      ),
    },
    {
      key: 'whatsapp',
      name: tr('واتساب', 'WhatsApp'),
      subtitle: tr('مراسلة فورية عبر WhatsApp', 'Instant messaging via WhatsApp'),
      href: normalizeWhatsAppUrl(socialLinks.whatsapp),
      accent: 'text-[#25D366]',
      icon: (
        <svg viewBox="0 0 24 24" className="h-6 w-6 fill-current" aria-hidden="true">
          <path d="M20.52 3.48A11.86 11.86 0 0 0 12.04 0C5.47 0 .12 5.35.12 11.92c0 2.1.55 4.15 1.6 5.96L0 24l6.3-1.65a11.9 11.9 0 0 0 5.74 1.46h.01c6.57 0 11.92-5.35 11.92-11.92 0-3.18-1.24-6.18-3.45-8.41zM12.05 21.8a9.87 9.87 0 0 1-5.04-1.38l-.36-.21-3.74.98 1-3.65-.24-.37a9.86 9.86 0 0 1-1.52-5.25c0-5.45 4.44-9.89 9.9-9.89 2.64 0 5.13 1.03 7 2.9a9.83 9.83 0 0 1 2.9 7c0 5.45-4.44 9.87-9.9 9.87zm5.43-7.4c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.07-.15-.67-1.61-.92-2.2-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.22 3.08c.15.2 2.1 3.2 5.08 4.49.71.3 1.26.49 1.69.62.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.69.25-1.29.17-1.41-.07-.12-.27-.2-.57-.35z" />
        </svg>
      ),
    },
  ];

  const anyConfigured = platforms.some((p) => Boolean(p.href));

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-teal-700 dark:text-teal-400">{appTitle}</p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            {tr('تواصل معي', 'Contact')}
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed max-w-2xl">
            {getDisplayContactNote(socialLinks.contactNote, lang)}
          </p>
        </div>
        {isAdmin && onOpenAdminSettings && (
          <button
            type="button"
            onClick={onOpenAdminSettings}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2 text-xs font-semibold text-teal-700 dark:text-teal-400 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap min-h-[40px]"
          >
            {tr('تعديل الروابط', 'Edit Links')}
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {platforms.map((platform) => {
          const cardInner = (
            <div className="flex items-center justify-between gap-4 h-full">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className={`h-11 w-11 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0 ${platform.accent}`}>
                  {platform.icon}
                </div>
                <div className="min-w-0">
                  <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    {platform.name}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {platform.href ? platform.subtitle : tr('لم يُضَف الرابط بعد', 'Not added yet')}
                  </p>
                </div>
              </div>
              {platform.href && (
                <ExternalLink className="h-4 w-4 text-slate-400 shrink-0" />
              )}
            </div>
          );

          if (platform.href) {
            return (
              <a
                key={platform.key}
                href={platform.href}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 hover:border-teal-600/40 hover:bg-slate-50/70 dark:hover:bg-slate-800/50 transition-colors"
              >
                {cardInner}
              </a>
            );
          }

          return (
            <div
              key={platform.key}
              className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white/70 dark:bg-slate-900/60 p-5 opacity-75"
            >
              {cardInner}
            </div>
          );
        })}
      </div>

      {!anyConfigured && isAdmin && (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {tr(
            'يمكنك إضافة روابط فيسبوك وإنستغرام ويوتيوب وتيك توك وتيليغرام وواتساب من «لوحة المدير» ← «الإعدادات والتواصل».',
            'You can add Facebook, Instagram, YouTube, TikTok, Telegram, and WhatsApp links from Admin Panel → Settings & Contact.',
          )}
        </p>
      )}
    </div>
  );
}
