// Little drawings used around the app: one orb per body type, plus icons
// for the other screens. Plain SVG, so they need no image files.
import { useId } from 'react';

function Svg({ size, label, children }) {
  return (
    <svg className="art" width={size} height={size} viewBox="0 0 100 100" role={label ? 'img' : undefined}
      aria-label={label} aria-hidden={label ? undefined : true}>
      {children}
    </svg>
  );
}

function Star({ id }) {
  return (
    <>
      <defs>
        <radialGradient id={id} cx="40%" cy="38%" r="65%">
          <stop offset="0" stopColor="#fff7c9" />
          <stop offset="0.55" stopColor="#ffd95e" />
          <stop offset="1" stopColor="#ff9f43" />
        </radialGradient>
      </defs>
      <g stroke="#ffd95e" strokeWidth="5" strokeLinecap="round" opacity="0.9">
        {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
          <line key={a} x1="50" y1="8" x2="50" y2="17" transform={`rotate(${a} 50 50)`} />
        ))}
      </g>
      <circle cx="50" cy="50" r="27" fill={`url(#${id})`} />
      <circle cx="41" cy="41" r="6" fill="#fff" opacity="0.55" />
    </>
  );
}

function Planet({ id }) {
  return (
    <>
      <defs>
        <radialGradient id={id} cx="38%" cy="35%" r="70%">
          <stop offset="0" stopColor="#c6fff0" />
          <stop offset="0.6" stopColor="#5fe0b7" />
          <stop offset="1" stopColor="#2a9d8f" />
        </radialGradient>
        <clipPath id={`${id}c`}><circle cx="50" cy="50" r="28" /></clipPath>
      </defs>
      <ellipse cx="50" cy="52" rx="45" ry="11" fill="none" stroke="#ff6fae" strokeWidth="5" transform="rotate(-18 50 52)" />
      <circle cx="50" cy="50" r="28" fill={`url(#${id})`} />
      <g clipPath={`url(#${id}c)`} fill="#2a9d8f" opacity="0.35">
        <rect x="15" y="40" width="70" height="6" rx="3" />
        <rect x="15" y="56" width="70" height="4" rx="2" />
      </g>
      <path d="M8 66 A45 11 -18 0 0 92 38" fill="none" stroke="#ff6fae" strokeWidth="5" strokeLinecap="round"
        transform="rotate(0 50 52)" />
    </>
  );
}

function BlackHole({ id }) {
  return (
    <>
      <defs>
        <radialGradient id={id} cx="50%" cy="50%" r="50%">
          <stop offset="0.45" stopColor="#b49cff" stopOpacity="0.9" />
          <stop offset="1" stopColor="#b49cff" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="50" cy="50" r="46" fill={`url(#${id})`} />
      <ellipse cx="50" cy="50" rx="44" ry="12" fill="none" stroke="#ffd95e" strokeWidth="4" transform="rotate(-12 50 50)" opacity="0.9" />
      <circle cx="50" cy="50" r="21" fill="#120b2a" stroke="#e5dcff" strokeWidth="3" />
      <path d="M8 58 A44 12 -12 0 0 92 42" fill="none" stroke="#ffd95e" strokeWidth="4" strokeLinecap="round" />
    </>
  );
}

function Galaxy({ id }) {
  return (
    <>
      <defs>
        <radialGradient id={id} cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="#fff" />
          <stop offset="0.35" stopColor="#ffb3d4" />
          <stop offset="1" stopColor="#ff6fae" stopOpacity="0" />
        </radialGradient>
      </defs>
      <g fill="none" stroke="#ff6fae" strokeWidth="6" strokeLinecap="round" opacity="0.85">
        <path d="M50 50 C 50 30, 78 28, 84 46" />
        <path d="M50 50 C 50 70, 22 72, 16 54" />
      </g>
      <g fill="none" stroke="#b49cff" strokeWidth="4" strokeLinecap="round" opacity="0.8">
        <path d="M50 50 C 68 50, 70 78, 52 84" />
        <path d="M50 50 C 32 50, 30 22, 48 16" />
      </g>
      <circle cx="50" cy="50" r="20" fill={`url(#${id})`} />
      <g fill="#fff">
        <circle cx="80" cy="30" r="2" /><circle cx="22" cy="72" r="2" /><circle cx="70" cy="80" r="1.5" />
      </g>
    </>
  );
}

const ICONS = {
  telescope: (
    <>
      <g stroke="#e5dcff" strokeWidth="5" strokeLinecap="round">
        <line x1="50" y1="56" x2="34" y2="88" /><line x1="50" y1="56" x2="66" y2="88" /><line x1="50" y1="56" x2="50" y2="88" />
      </g>
      <rect x="18" y="34" width="62" height="18" rx="9" fill="#ff6fae" transform="rotate(-28 50 44)" />
      <rect x="70" y="18" width="16" height="24" rx="5" fill="#ffd95e" transform="rotate(-28 78 30)" />
      <circle cx="50" cy="56" r="6" fill="#5fe0b7" />
      <path d="M84 8 l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2z" fill="#ffd95e" />
    </>
  ),
  dome: (
    <>
      <path d="M18 62 A32 32 0 0 1 82 62 Z" fill="#e5dcff" />
      <rect x="44" y="30" width="12" height="32" fill="#2b1d5c" />
      <rect x="14" y="62" width="72" height="24" rx="4" fill="#ff6fae" />
      <rect x="44" y="70" width="12" height="16" rx="2" fill="#2b1d5c" />
      <circle cx="74" cy="20" r="3" fill="#ffd95e" /><circle cx="24" cy="26" r="2" fill="#fff" />
    </>
  ),
  rocket: (
    <>
      <path d="M50 10 C 66 22, 68 46, 62 66 L 38 66 C 32 46, 34 22, 50 10 Z" fill="#e5dcff" />
      <circle cx="50" cy="38" r="8" fill="#5fe0b7" stroke="#2b1d5c" strokeWidth="3" />
      <path d="M38 52 L 24 70 L 38 66 Z M62 52 L 76 70 L 62 66 Z" fill="#ff6fae" />
      <path d="M42 68 Q 50 92 58 68 Z" fill="#ffd95e" />
    </>
  ),
  chart: (
    <>
      <rect x="14" y="14" width="72" height="72" rx="14" fill="#e5dcff" />
      <rect x="26" y="52" width="12" height="24" rx="4" fill="#5fe0b7" />
      <rect x="44" y="36" width="12" height="40" rx="4" fill="#ff6fae" />
      <rect x="62" y="26" width="12" height="50" rx="4" fill="#ffd95e" />
    </>
  ),
  people: (
    <>
      <circle cx="36" cy="36" r="13" fill="#ffd95e" />
      <path d="M14 82 C 14 60, 58 60, 58 82 Z" fill="#ffd95e" />
      <circle cx="66" cy="40" r="11" fill="#5fe0b7" />
      <path d="M48 84 C 48 64, 86 64, 86 84 Z" fill="#5fe0b7" />
    </>
  ),
  scroll: (
    <>
      <rect x="22" y="16" width="56" height="68" rx="10" fill="#e5dcff" />
      <g stroke="#b49cff" strokeWidth="5" strokeLinecap="round">
        <line x1="34" y1="34" x2="66" y2="34" /><line x1="34" y1="48" x2="66" y2="48" /><line x1="34" y1="62" x2="54" y2="62" />
      </g>
      <circle cx="72" cy="74" r="14" fill="#ff6fae" />
      <path d="M72 66 V74 L78 78" stroke="#fff" strokeWidth="4" fill="none" strokeLinecap="round" />
    </>
  ),
  sparkle: <path d="M50 8 C 54 38, 62 46, 92 50 C 62 54, 54 62, 50 92 C 46 62, 38 54, 8 50 C 38 46, 46 38, 50 8 Z" fill="#ffd95e" />,
};

const ORBS = { star: Star, exoplanet: Planet, black_hole: BlackHole, galaxy: Galaxy };

// <Orb type="star" size={80} />
export function Orb({ type, size = 64, label }) {
  const id = useId().replace(/:/g, '');
  const Draw = ORBS[type] || Star;
  return <Svg size={size} label={label}><Draw id={`g${id}`} /></Svg>;
}

// <Icon name="telescope" size={64} />
export function Icon({ name, size = 64, label }) {
  return <Svg size={size} label={label}>{ICONS[name]}</Svg>;
}

// Picture for a page header: a body type or an icon name.
export function Art({ name, size = 72 }) {
  return ORBS[name] ? <Orb type={name} size={size} /> : <Icon name={name} size={size} />;
}
