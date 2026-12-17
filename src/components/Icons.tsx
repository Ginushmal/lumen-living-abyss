import type { CSSProperties, ReactNode } from 'react';
import type { SpeciesId } from '../data/species';

interface IconProps {
  className?: string;
  size?: number;
}

const base = (size: number, className?: string) => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.5,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  className,
  'aria-hidden': true,
  focusable: false as const,
});

export function Logomark({ size = 32, className }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} aria-hidden focusable="false">
      <circle cx="15.5" cy="16" r="12.6" stroke="currentColor" strokeWidth="1.15" opacity="0.46" />
      <path d="M5.6 16.2c4.8-9 15.4-9 20 0-4.6 9-15.2 9-20 0Z" stroke="currentColor" strokeWidth="1.35" />
      <circle cx="15.7" cy="16.2" r="4.2" fill="currentColor" />
      <circle cx="17" cy="14.9" r="1.45" fill="#03101a" />
      <circle cx="28.4" cy="21.2" r="2.2" fill="#ffd39a" />
    </svg>
  );
}

const iconPaths: Record<string, ReactNode> = {
  arrowDown: (
    <>
      <path d="M12 4v15" />
      <path d="m6.5 13.5 5.5 5.5 5.5-5.5" />
    </>
  ),
  arrowRight: (
    <>
      <path d="M4.5 12h15" />
      <path d="m13.5 6.5 5.5 5.5-5.5 5.5" />
    </>
  ),
  arrowLeft: (
    <>
      <path d="M19.5 12h-15" />
      <path d="m10.5 6.5-5.5 5.5 5.5 5.5" />
    </>
  ),
  arrowUpRight: (
    <>
      <path d="M7 17 17 7" />
      <path d="M8.5 7H17v8.5" />
    </>
  ),
  close: (
    <>
      <path d="m6 6 12 12" />
      <path d="M18 6 6 18" />
    </>
  ),
  camera: (
    <>
      <path d="M4 8.6A1.6 1.6 0 0 1 5.6 7h2.1l1.1-1.9h6.4L16.3 7h2.1A1.6 1.6 0 0 1 20 8.6v8.8a1.6 1.6 0 0 1-1.6 1.6H5.6A1.6 1.6 0 0 1 4 17.4V8.6Z" />
      <circle cx="12" cy="12.8" r="3.3" />
    </>
  ),
  ripple: (
    <>
      <circle cx="12" cy="12" r="2.1" />
      <path d="M7.7 7.7a6 6 0 0 0 0 8.6M16.3 7.7a6 6 0 0 1 0 8.6" />
      <path d="M4.9 4.9a10 10 0 0 0 0 14.2M19.1 4.9a10 10 0 0 1 0 14.2" opacity="0.55" />
    </>
  ),
  guide: (
    <>
      <path d="M5 5.2c2.5-.7 4.8-.4 7 1.1 2.2-1.5 4.5-1.8 7-1.1v13c-2.5-.7-4.8-.4-7 1.1-2.2-1.5-4.5-1.8-7-1.1v-13Z" />
      <path d="M12 6.3v13" opacity="0.55" />
      <path d="M7.8 9.2c1.1-.2 2 0 2.8.4M13.4 9.6c.8-.4 1.7-.6 2.8-.4M7.8 12.2c1.1-.2 2 0 2.8.4M13.4 12.6c.8-.4 1.7-.6 2.8-.4" opacity="0.55" />
    </>
  ),
  gear: (
    <>
      <circle cx="12" cy="12" r="3.1" />
      <path d="M12 3.4v2.2M12 18.4v2.2M3.4 12h2.2M18.4 12h2.2M5.9 5.9l1.6 1.6M16.5 16.5l1.6 1.6M18.1 5.9l-1.6 1.6M7.5 16.5l-1.6 1.6" />
      <circle cx="12" cy="12" r="6.9" opacity="0.38" />
    </>
  ),
  grid: (
    <>
      <rect x="4" y="4" width="16" height="16" rx="1.6" />
      <path d="M9.4 4v16M14.6 4v16M4 9.4h16M4 14.6h16" opacity="0.65" />
    </>
  ),
  check: <path d="m5 12.6 4.6 4.6L19.2 7.4" />,
  spark: (
    <>
      <path d="M12 3.5c.6 4.7 2.8 7 7.5 8.5-4.7 1.5-6.9 3.8-7.5 8.5-.6-4.7-2.8-7-7.5-8.5 4.7-1.5 6.9-3.8 7.5-8.5Z" />
    </>
  ),
  mouse: (
    <>
      <rect x="7.2" y="3.4" width="9.6" height="17.2" rx="4.8" />
      <path d="M12 7v3.4" />
    </>
  ),
  droplet: (
    <>
      <path d="M12 3.6c3.4 4.3 5.7 7.3 5.7 10.4a5.7 5.7 0 0 1-11.4 0c0-3.1 2.3-6.1 5.7-10.4Z" />
      <path d="M9.5 14.2a2.8 2.8 0 0 0 2.3 2.7" opacity="0.6" />
    </>
  ),
  wave: (
    <>
      <path d="M3 9.2c2.5-3 5-3 7.5 0s5 3 7.5 0 2.5-2.2 3-1.6" />
      <path d="M3 14.2c2.5-3 5-3 7.5 0s5 3 7.5 0 2.5-2.2 3-1.6" opacity="0.65" />
      <path d="M3 19.2c2.5-3 5-3 7.5 0s5 3 7.5 0 2.5-2.2 3-1.6" opacity="0.35" />
    </>
  ),
  still: (
    <>
      <circle cx="12" cy="12" r="7.8" opacity="0.4" />
      <circle cx="12" cy="12" r="3.6" />
      <path d="M12 12h.01" strokeWidth="2.4" />
    </>
  ),
  frame: (
    <>
      <path d="M4 9V5.6A1.6 1.6 0 0 1 5.6 4H9M15 4h3.4A1.6 1.6 0 0 1 20 5.6V9M20 15v3.4a1.6 1.6 0 0 1-1.6 1.6H15M9 20H5.6A1.6 1.6 0 0 1 4 18.4V15" />
      <circle cx="12" cy="12" r="3" opacity="0.6" />
    </>
  ),
};

export function Icon({ name, size = 18, className }: IconProps & { name: keyof typeof iconPaths | string }) {
  return (
    <svg {...base(size, className)}>
      {iconPaths[name] ?? iconPaths.spark}
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/*  Specimen sigils                                                    */
/* ------------------------------------------------------------------ */

export type SigilId = SpeciesId;

const SIGILS: Record<SigilId, ReactNode> = {
  aurelia: (
    <>
      <path d="M5 19c1.2-8.5 8-13 15-13s13.8 4.5 15 13c-3 2.2-5.5.2-8 1.6-2 1.4-3.6-.8-7 0-3.4-.8-5 1.4-7 0-2.5-1.4-5 .6-8-1.6Z" />
      <path d="M11 22c-.8 3.2-2.4 5.2-1.2 9.5M16.5 22c.4 4-1.4 6.5.2 11M22 22c.8 3.6 2.5 5.4 1.4 9.2M27.4 21.6c-1 3 1.2 5.8.2 8.6" opacity="0.72" />
      <circle cx="16" cy="14.6" r="2.2" fill="currentColor" stroke="none" />
      <circle cx="24" cy="14.6" r="2.2" fill="currentColor" stroke="none" />
      <path d="M20 6.6v5.8" opacity="0.5" />
      <path d="M11 11.2c2-2.4 4.4-3.4 6.6-3.8" opacity="0.4" />
    </>
  ),
  vesper: (
    <>
      <path d="M4.5 22.2c4.2-5.2 9.8-5.2 14 0-4.2 5.2-9.8 5.2-14 0Zm14 0 4.2-3.3v6.6l-4.2-3.3Z" />
      <path d="M16.5 14.2c4.2-4.8 9.4-4.8 13.6 0-4.2 4.8-9.4 4.8-13.6 0Zm13.6 0 4-3.1v6.2l-4-3.1Z" />
      <path d="M19.5 30c3.3-3.8 7.6-3.8 10.9 0-3.3 3.8-7.6 3.8-10.9 0Zm10.9 0 3.2-2.5v5l-3.2-2.5Z" />
      <circle cx="8" cy="22.2" r="1.05" fill="currentColor" stroke="none" />
      <circle cx="20.5" cy="14.2" r="1.05" fill="currentColor" stroke="none" />
      <circle cx="23.2" cy="30" r="1.05" fill="currentColor" stroke="none" />
    </>
  ),
  manta: (
    <>
      <path d="M20 7c4 3 10.5 8 17 8.8-5.4 1.4-8 5.4-12.2 6.6-2.2.6-3.6 2.6-4.8 5.6-1.2-3-2.6-5-4.8-5.6C11 21.2 8.4 17.2 3 15.8 9.5 15 16 10 20 7Z" />
      <path d="M20 28c.2 3.2.8 5.2 2 7.5" opacity="0.72" />
      <circle cx="20" cy="13" r="1.25" fill="currentColor" stroke="none" />
      <circle cx="14.2" cy="17" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="25.8" cy="17" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="26.8" cy="21.8" r="0.8" fill="currentColor" stroke="none" />
      <circle cx="13.2" cy="21.8" r="0.8" fill="currentColor" stroke="none" />
      <circle cx="18" cy="20.8" r="0.65" fill="currentColor" stroke="none" />
      <circle cx="22" cy="20.8" r="0.65" fill="currentColor" stroke="none" />
      <path d="M14.2 17 18 20.8l2-2.8 2.8 3.8M26.8 21.8 22 20.8M13.2 21.8 18 20.8" opacity="0.36" />
    </>
  ),
  sepia: (
    <>
      <path d="M20 4.6c5 4.6 8.2 10.4 7.6 16.5-.4 4.2-3.4 6.8-7.6 6.8s-7.2-2.6-7.6-6.8C11.8 15 15 9.2 20 4.6Z" />
      <path d="M11.5 17.8c-3 .6-4.6 3.2-3.8 6.8M28.5 17.8c3 .6 4.6 3.2 3.8 6.8" opacity="0.72" />
      <path d="M15.2 28.6c-.8 2.4-2.4 3.8-2.1 6.2M18 29.3c-.3 2.4-1.3 3.9-.4 5.8M22 29.3c.3 2.4 1.3 3.9.4 5.8M24.8 28.6c.8 2.4 2.4 3.8 2.1 6.2" opacity="0.72" />
      <circle cx="16.6" cy="17.8" r="2.2" />
      <circle cx="23.4" cy="17.8" r="2.2" />
      <circle cx="16.6" cy="17.8" r="0.8" fill="currentColor" stroke="none" />
      <circle cx="23.4" cy="17.8" r="0.8" fill="currentColor" stroke="none" />
      <circle cx="20" cy="10.2" r="0.95" fill="currentColor" stroke="none" />
      <circle cx="16.8" cy="12.8" r="0.65" fill="currentColor" stroke="none" />
      <circle cx="23.2" cy="12.8" r="0.65" fill="currentColor" stroke="none" />
      <path d="M13.5 22.5c1.4 1 2.8 1 4.2.2M22.3 22.7c1.4.8 2.8.8 4.2-.2" opacity="0.45" />
    </>
  ),
  sipho: (
    <>
      <path d="M20 37c-1-7 2.2-11.5.2-18-1.7-5.4 1.6-8.3.4-14" />
      <path d="M17 12.5c2 4.5 4.4 7 7.4 9M16 22.5c2.4 4.2 5.6 6.4 9 8M18.6 31.5c2.5 2.4 5.4 3.2 8.4 3.8" opacity="0.62" />
      <path d="M20.5 7c2.7-.4 4.5 1.6 4.4 4.1-2.8.4-4.7-1.3-4.4-4.1Zm-.5 9.4c3-.3 5 2 4.8 4.7-3.2.3-5.2-1.7-4.8-4.7Zm.3 9.2c3.1-.2 5.2 2 5 4.7-3.2.3-5.3-1.6-5-4.7Zm-.4 8.2c2.8-.1 4.5 1.9 4.4 4.3-2.9.2-4.7-1.5-4.4-4.3Z" />
      <circle cx="17.2" cy="18" r="0.95" fill="currentColor" stroke="none" />
      <circle cx="16.5" cy="27" r="0.95" fill="currentColor" stroke="none" />
      <path d="M20.4 7.2c.2 10.2 1.7 20.2 0 29.4" opacity="0.35" />
    </>
  ),
  anguilla: (
    <>
      <path d="M3.6 25.5c4.6-8.8 9.4-9 14.1-1.4 3.7 6 7.4 5.3 11.2-.8 2.2-3.5 4.8-4.9 8.2-5" />
      <path d="M3.6 25.5c4.6 5 9.4 4.4 14.1-1.4 3.7-4.6 7.4-4 11.2 3.4 2.2 4.3 4.8 5.2 8.2 4.6" opacity="0.55" />
      <path d="m8.4 20.2 2.4 4.7-3.6-.6M15.8 26.3l2.6 4.4-3.5-1M28 24.3l1.2 4.6-3-1.8" opacity="0.9" />
      <path d="M36.4 20.8c.5-2.8 2-2.6 1.8 0" opacity="0.7" />
      <circle cx="35.4" cy="24.6" r="0.95" fill="currentColor" stroke="none" />
      <circle cx="19.8" cy="30.2" r="0.75" fill="currentColor" stroke="none" />
      <circle cx="29.8" cy="21.6" r="0.75" fill="currentColor" stroke="none" />
    </>
  ),
  noctiluca: (
    <>
      <path d="M19.5 4.5c1 8 5.2 12.2 14.6 14.5-9.4 2.3-13.6 6.5-14.6 14.5-1-8-5.2-12.2-14.6-14.5C14.3 16.7 18.5 12.5 19.5 4.5Z" />
      <path d="M31.4 6.2c.4 2.8 1.8 4.3 4.8 5-3 .7-4.4 2.2-4.8 5-.4-2.8-1.8-4.3-4.8-5 3-.7 4.4-2.2 4.8-5Z" />
      <circle cx="8.2" cy="31.4" r="1.15" fill="currentColor" stroke="none" />
      <circle cx="33.4" cy="30.4" r="1.35" fill="currentColor" stroke="none" />
      <circle cx="7.2" cy="8.2" r="1" fill="currentColor" stroke="none" />
      <path d="M20.6 14.5c2.4.4 3.6 2 4.2 4.4" opacity="0.45" />
    </>
  ),
  balaena: (
    <>
      <path d="M3.2 23.6c2.4-3 4.6-4.2 6.8-3.6 1.1-2.2 2.9-3.2 5.2-3 5.4.8 13.2 3.4 21.4 1.8-.2 6.8-4.2 11.4-11.2 12.6-8.2 1.4-15.6-1.2-20-6.4-1-1.2-1.8-1.6-2.2-1.4Z" />
      <path d="M4.6 23.2c2.2-3 4.2-4.6 5.6-5.6 2.2-.8 4 .2 5.2 2.2" opacity="0.6" />
      <path d="M10.6 28.6c3.2 2.4 7.6 3.4 12.6 2.8" opacity="0.55" />
      <path d="M13.2 29.6c2.8 1.4 6.2 2 10 1.6M16.2 30.8c2.4.6 4.8.7 7.2.4" opacity="0.38" />
      <circle cx="31.8" cy="22.6" r="0.95" fill="currentColor" stroke="none" />
      <circle cx="16.4" cy="19.6" r="1.1" fill="currentColor" stroke="none" />
      <circle cx="21.6" cy="20.6" r="0.85" fill="currentColor" stroke="none" />
      <circle cx="25.4" cy="18.8" r="1.15" fill="currentColor" stroke="none" />
      <circle cx="19.4" cy="24.2" r="0.7" fill="currentColor" stroke="none" />
      <circle cx="26.8" cy="23.2" r="0.75" fill="currentColor" stroke="none" />
      <path d="M16.4 19.6 21.6 20.6l3.8-1.8 1.4 4.4-7.4-.8-4.4-3.2 1.4-3.8M19.4 24.2l2.2-3.6M26.8 23.2 25.4 18.8" opacity="0.4" />
    </>
  ),
};

export function Sigil({
  id,
  size = 44,
  className,
  style,
}: {
  id: SigilId;
  size?: number;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.35"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      style={style}
      aria-hidden
      focusable="false"
    >
      {SIGILS[id]}
    </svg>
  );
}

export function pad2(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}
