import { useEffect, useState } from 'react';
import { CalendarDays, Clock } from 'lucide-react';

interface LiveDateTimeProps {
  variant?: 'bar' | 'compact';
  className?: string;
}

export function LiveDateTime({ variant = 'bar', className = '' }: LiveDateTimeProps) {
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const dateText = now.toLocaleDateString('ar-DZ', {
    weekday: variant === 'bar' ? 'long' : undefined,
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
        <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
          <CalendarDays className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400 shrink-0" />
          <span className="truncate">{dateText}</span>
        </span>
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
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
        <CalendarDays className="h-4 w-4 text-teal-700 dark:text-teal-400 shrink-0" />
        <span className="font-medium">{dateText}</span>
      </span>
      <span className="h-3.5 w-px bg-slate-200 dark:bg-slate-700" aria-hidden="true" />
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
        <Clock className="h-4 w-4 text-teal-700 dark:text-teal-400 shrink-0" />
        <span className="font-num font-semibold text-slate-900 dark:text-white tracking-wide">
          {timeText}
        </span>
      </span>
    </div>
  );
}
