import { useEffect, useState } from 'react';
import { CalendarDays, Clock } from 'lucide-react';
import { useLanguage, type Language } from '../lib/i18n.tsx';

interface LiveDateTimeProps {
  variant?: 'bar' | 'compact';
  className?: string;
}

function formatHijriDate(date: Date, includeWeekday: boolean, lang: Language): string {
  const options: Intl.DateTimeFormatOptions = {
    weekday: includeWeekday ? 'long' : undefined,
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  };
  const locales =
    lang === 'en'
      ? ['en-US-u-ca-islamic-umalqura', 'en-u-ca-islamic']
      : [
          'ar-DZ-u-ca-islamic-umalqura-nu-latn',
          'ar-SA-u-ca-islamic-umalqura-nu-latn',
          'ar-u-ca-islamic-nu-latn',
        ];
  for (const loc of locales) {
    try {
      const formatted = new Intl.DateTimeFormat(loc, options).format(date);
      if (formatted) {
        if (lang === 'en') {
          return /ah/i.test(formatted) ? formatted : `${formatted} AH`;
        }
        return formatted.includes('هـ') ? formatted : `${formatted} هـ`;
      }
    } catch {
      // try next locale fallback
    }
  }
  return '';
}

export function LiveDateTime({ variant = 'bar', className = '' }: LiveDateTimeProps) {
  const { lang } = useLanguage();
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const hijriText = formatHijriDate(now, variant === 'bar', lang);

  const gregorianText = now.toLocaleDateString(lang === 'en' ? 'en-US' : 'ar-DZ', {
    year: 'numeric',
    month: variant === 'bar' ? 'long' : 'short',
    day: 'numeric',
  });

  const timeText = now.toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    second: variant === 'bar' ? '2-digit' : undefined,
    hour12: false,
  });

  if (variant === 'compact') {
    return (
      <div
        className={`flex items-center justify-between gap-3 text-[11px] text-slate-600 dark:text-slate-300 ${className}`}
        aria-live="off"
      >
        <div className="inline-flex items-center gap-2 min-w-0">
          <CalendarDays className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400 shrink-0" />
          <div className="flex flex-col leading-tight min-w-0">
            {hijriText && (
              <span className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                {hijriText}
              </span>
            )}
            <span className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
              {gregorianText}
            </span>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 shrink-0 font-num font-semibold text-slate-800 dark:text-slate-100">
          <Clock className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" />
          <span>{timeText}</span>
        </span>
      </div>
    );
  }

  return (
    <div
      className={`inline-flex items-center gap-4 text-xs text-slate-600 dark:text-slate-300 ${className}`}
      aria-live="off"
    >
      <div className="inline-flex items-center gap-2 whitespace-nowrap">
        <CalendarDays className="h-4 w-4 text-teal-700 dark:text-teal-400 shrink-0" />
        <div className={`flex flex-col leading-tight ${lang === 'en' ? 'text-left' : 'text-right'}`}>
          {hijriText && (
            <span className="text-[11px] font-semibold text-slate-900 dark:text-white">
              {hijriText}
            </span>
          )}
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            {gregorianText}
          </span>
        </div>
      </div>
      <span className="h-5 w-px bg-slate-200 dark:bg-slate-700" aria-hidden="true" />
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
        <Clock className="h-4 w-4 text-teal-700 dark:text-teal-400 shrink-0" />
        <span className="font-num font-semibold text-slate-900 dark:text-white tracking-wide">
          {timeText}
        </span>
      </span>
    </div>
  );
}
