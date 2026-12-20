import { useId } from 'react';

export function BrandLogo({
  size = 36,
  className = '',
}: {
  size?: number;
  className?: string;
  animate?: boolean;
}) {
  const uid = useId().replace(/:/g, '');
  const bgId = `taklufati-logo-bg-${uid}`;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      width={size}
      height={size}
      fill="none"
      className={`shrink-0 ${className}`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={bgId} x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0F766E" />
          <stop offset="100%" stopColor="#0D4F4A" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="15" fill={`url(#${bgId})`} />
      <rect x="5" y="5" width="54" height="54" rx="11" stroke="#FFFFFF" strokeOpacity="0.2" strokeWidth="1.2" />
      <circle cx="32" cy="18.5" r="2.7" fill="#FFFFFF" />
      <path d="M15.5 36C15.5 26.89 22.89 19.5 32 19.5C41.11 19.5 48.5 26.89 48.5 36H15.5Z" fill="#FFFFFF" />
      <circle cx="32" cy="28.7" r="2" fill="#0F766E" />
      <rect x="25.5" y="31.8" width="13" height="2" rx="1" fill="#0F766E" />
      <rect x="13" y="38.2" width="38" height="3.2" rx="1.6" fill="#FFFFFF" />
      <rect x="19.5" y="44.2" width="25" height="2.4" rx="1.2" fill="#99F6E4" />
      <rect x="24.5" y="48.8" width="15" height="2.2" rx="1.1" fill="#FFFFFF" fillOpacity="0.72" />
    </svg>
  );
}
