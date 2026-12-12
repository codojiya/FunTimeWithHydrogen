import { useEffect, useState, type ReactNode } from 'react';

export type CharacterVariant = 0 | 1 | 2 | 3 | 4 | 5;
export type CharacterMood =
  | 'idle'
  | 'listening'
  | 'happy'
  | 'oops'
  | 'curious'
  | 'searching'
  | 'ready';

interface CharacterProfile {
  backdrop: string;
  sweater: string;
  collar: string;
  skin: string;
  hair: string;
  cheeks: string;
  silhouette: 'studio' | 'bob' | 'curly' | 'bun' | 'crop' | 'waves';
  glasses?: 'round' | 'square';
  headphones?: boolean;
}

const PROFILES: CharacterProfile[] = [
  {
    backdrop: '#DCE4FA',
    sweater: '#4C63C7',
    collar: '#EEF2FD',
    skin: '#F2C5AB',
    hair: '#262333',
    cheeks: '#E89B8B',
    silhouette: 'studio',
    headphones: true,
  },
  {
    backdrop: '#DFECE5',
    sweater: '#327A58',
    collar: '#F2F7F4',
    skin: '#D69470',
    hair: '#1D1B22',
    cheeks: '#C77965',
    silhouette: 'bob',
    glasses: 'round',
  },
  {
    backdrop: '#F4E6D6',
    sweater: '#B86938',
    collar: '#FAF3EA',
    skin: '#F5D0B8',
    hair: '#5A3828',
    cheeks: '#E79A85',
    silhouette: 'curly',
  },
  {
    backdrop: '#E8E2F5',
    sweater: '#66579C',
    collar: '#F3F0FA',
    skin: '#BD7D5C',
    hair: '#211D29',
    cheeks: '#AE6955',
    silhouette: 'bun',
    glasses: 'square',
  },
  {
    backdrop: '#F2E0E2',
    sweater: '#AD4A53',
    collar: '#FBF1F2',
    skin: '#EBB493',
    hair: '#372B28',
    cheeks: '#DE8B82',
    silhouette: 'crop',
  },
  {
    backdrop: '#E2EAF4',
    sweater: '#3D6E8F',
    collar: '#F0F5FA',
    skin: '#E0A887',
    hair: '#2A2530',
    cheeks: '#D48978',
    silhouette: 'waves',
    headphones: true,
  },
];

function renderSilhouetteBack(s: CharacterProfile['silhouette'], hair: string): ReactNode {
  switch (s) {
    case 'bob':
      return (
        <path
          d="M34 62 C30 34 45 24 60 24 C75 24 90 34 86 62 L88 86 C81 88 76 83 75 77 L45 77 C44 83 39 88 32 86 Z"
          fill={hair}
        />
      );
    case 'bun':
      return (
        <g fill={hair}>
          <circle cx="60" cy="21" r="12" />
          <path d="M37 56 C37 32 83 32 83 56 Z" />
        </g>
      );
    case 'curly':
      return (
        <g fill={hair}>
          <circle cx="38" cy="40" r="13" />
          <circle cx="60" cy="29" r="15" />
          <circle cx="82" cy="40" r="13" />
          <circle cx="34" cy="56" r="11" />
          <circle cx="86" cy="56" r="11" />
        </g>
      );
    case 'waves':
      return (
        <path
          d="M34 55 C32 30 46 24 60 24 C74 24 88 30 86 55 C88 70 84 82 78 86 L42 86 C36 82 32 70 34 55 Z"
          fill={hair}
        />
      );
    default:
      return null;
  }
}

function renderHairFront(s: CharacterProfile['silhouette'], hair: string): ReactNode {
  switch (s) {
    case 'studio':
      return (
        <path
          d="M38 52 C38 30 82 30 82 52 C74 42 63 39 50 43 C44 45 40 48 38 52 Z"
          fill={hair}
        />
      );
    case 'bob':
      return (
        <path
          d="M38 50 C43 34 77 34 82 50 C71 42 52 41 38 50 Z"
          fill={hair}
        />
      );
    case 'curly':
      return (
        <path
          d="M40 47 C48 34 72 34 80 47 C70 40 50 40 40 47 Z"
          fill={hair}
        />
      );
    case 'bun':
      return (
        <path
          d="M39 50 C45 35 75 35 81 50 C70 43 50 43 39 50 Z"
          fill={hair}
        />
      );
    case 'crop':
      return (
        <path
          d="M38 51 C39 30 81 30 82 51 C74 39 46 39 38 51 Z"
          fill={hair}
        />
      );
    case 'waves':
      return (
        <path
          d="M38 51 C42 33 78 33 82 51 C72 41 58 40 48 45 C43 47 40 49 38 51 Z"
          fill={hair}
        />
      );
  }
}

export function CharacterIllustration({
  variant = 0,
  mood = 'idle',
  size = 104,
  className = '',
  label,
}: {
  variant?: number;
  mood?: CharacterMood;
  size?: number;
  className?: string;
  label?: string;
}) {
  const idx = (Math.abs(variant) % PROFILES.length) as CharacterVariant;
  const p = PROFILES[idx];
  const [reacting, setReacting] = useState(false);

  useEffect(() => {
    setReacting(true);
    const t = setTimeout(() => setReacting(false), 520);
    return () => clearTimeout(t);
  }, [mood]);

  const headTransform =
    mood === 'listening'
      ? 'rotate(-3.5deg) translateY(-1px)'
      : mood === 'happy' || mood === 'ready'
        ? 'translateY(-2px)'
        : mood === 'curious' || mood === 'searching'
          ? 'rotate(3deg)'
          : mood === 'oops'
            ? 'rotate(-2deg) translateY(1px)'
            : 'none';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      className={`shrink-0 select-none ${reacting ? 'animate-char-react' : ''} ${className}`}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      {/* Organic editorial backdrop shape (not a generic circle) */}
      <path
        d="M60 8 C91 8 112 27 112 60 C112 91 90 112 60 112 C28 112 8 92 8 60 C8 29 29 8 60 8 Z"
        fill={p.backdrop}
      />

      <clipPath id={`clip-char-${idx}-${size}`}>
        <path d="M60 8 C91 8 112 27 112 60 C112 91 90 112 60 112 C28 112 8 92 8 60 C8 29 29 8 60 8 Z" />
      </clipPath>

      <g clipPath={`url(#clip-char-${idx}-${size})`}>
        {/* Sweater / Torso */}
        <path
          d="M22 122 C22 92 38 84 60 84 C82 84 98 92 98 122 Z"
          fill={p.sweater}
        />
        <path
          d="M49 84 L60 95 L71 84"
          fill="none"
          stroke={p.collar}
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Neck */}
        <rect x="53" y="73" width="14" height="16" rx="6" fill={p.skin} />

        {/* Head Group */}
        <g
          style={{
            transform: headTransform,
            transformOrigin: '60px 66px',
            transition: 'transform 380ms cubic-bezier(0.2, 0, 0, 1)',
          }}
        >
          {renderSilhouetteBack(p.silhouette, p.hair)}

          {/* Ears */}
          <circle cx="38" cy="60" r="5.2" fill={p.skin} />
          <circle cx="82" cy="60" r="5.2" fill={p.skin} />

          {/* Face */}
          <rect x="40" y="36" width="40" height="45" rx="20" fill={p.skin} />

          {/* Subtle warmth on cheeks */}
          <ellipse cx="47" cy="64" rx="4.2" ry="2.4" fill={p.cheeks} fillOpacity="0.35" />
          <ellipse cx="73" cy="64" rx="4.2" ry="2.4" fill={p.cheeks} fillOpacity="0.35" />

          {renderHairFront(p.silhouette, p.hair)}

          {/* Eyes */}
          <g className={reacting ? 'animate-char-blink' : ''} style={{ transformOrigin: '60px 58px' }}>
            {mood === 'happy' || mood === 'ready' ? (
              <>
                <path d="M47 58 Q50.5 54 54 58" fill="none" stroke="#242026" strokeWidth="2.4" strokeLinecap="round" />
                <path d="M66 58 Q69.5 54 73 58" fill="none" stroke="#242026" strokeWidth="2.4" strokeLinecap="round" />
              </>
            ) : (
              <>
                <circle cx="50.5" cy="58" r="2.7" fill="#242026" />
                <circle cx="69.5" cy="58" r="2.7" fill="#242026" />
              </>
            )}
          </g>

          {/* Expressive Brows */}
          {mood === 'oops' ? (
            <>
              <path d="M46 50 L54 52.5" stroke={p.hair} strokeWidth="2.2" strokeLinecap="round" />
              <path d="M66 52.5 L74 50" stroke={p.hair} strokeWidth="2.2" strokeLinecap="round" />
            </>
          ) : mood === 'curious' || mood === 'searching' ? (
            <>
              <path d="M46 51 Q50 48.5 54 51" fill="none" stroke={p.hair} strokeWidth="2.1" strokeLinecap="round" />
              <path d="M66 49.5 Q70 47.5 74 50" fill="none" stroke={p.hair} strokeWidth="2.1" strokeLinecap="round" />
            </>
          ) : (
            <>
              <path d="M46 51 Q50 49 54 51" fill="none" stroke={p.hair} strokeWidth="2" strokeLinecap="round" />
              <path d="M66 51 Q70 49 74 51" fill="none" stroke={p.hair} strokeWidth="2" strokeLinecap="round" />
            </>
          )}

          {/* Glasses */}
          {p.glasses === 'round' && (
            <g stroke="#2B2D35" strokeWidth="2" fill="none">
              <circle cx="50.5" cy="58" r="6.8" />
              <circle cx="69.5" cy="58" r="6.8" />
              <line x1="57.3" y1="58" x2="62.7" y2="58" />
            </g>
          )}
          {p.glasses === 'square' && (
            <g stroke="#2B2D35" strokeWidth="2" fill="none">
              <rect x="43.5" y="52" width="14" height="11.5" rx="3" />
              <rect x="62.5" y="52" width="14" height="11.5" rx="3" />
              <line x1="57.5" y1="57" x2="62.5" y2="57" />
            </g>
          )}

          {/* Studio Headphones */}
          {(p.headphones || mood === 'listening') && (
            <g>
              <path
                d="M34 59 C34 32 86 32 86 59"
                fill="none"
                stroke={p.sweater}
                strokeWidth="4"
                strokeLinecap="round"
              />
              <rect x="29.5" y="52" width="8" height="16" rx="4" fill={p.sweater} />
              <rect x="82.5" y="52" width="8" height="16" rx="4" fill={p.sweater} />
            </g>
          )}

          {/* Mouth */}
          {mood === 'happy' || mood === 'ready' ? (
            <path d="M52 69 Q60 76 68 69" fill="none" stroke="#2B2424" strokeWidth="2.5" strokeLinecap="round" />
          ) : mood === 'oops' ? (
            <ellipse cx="60" cy="71" rx="3.4" ry="4" fill="#2B2424" />
          ) : mood === 'listening' ? (
            <path d="M55 70 Q60 72 65 70" fill="none" stroke="#2B2424" strokeWidth="2.2" strokeLinecap="round" />
          ) : (
            <path d="M54 69.5 Q60 73.5 66 69.5" fill="none" stroke="#2B2424" strokeWidth="2.2" strokeLinecap="round" />
          )}
        </g>

        {/* Contextual Props */}
        {mood === 'ready' && (
          <g transform="translate(82, 82)">
            <rect x="0" y="0" width="22" height="26" rx="4" fill="#FAF9F7" stroke={p.sweater} strokeWidth="2" />
            <line x1="5" y1="8" x2="17" y2="8" stroke={p.sweater} strokeWidth="2.2" strokeLinecap="round" />
            <line x1="5" y1="14" x2="14" y2="14" stroke={p.sweater} strokeWidth="2.2" strokeLinecap="round" />
          </g>
        )}
      </g>
    </svg>
  );
}

export const CharacterPortrait = CharacterIllustration;

export function SpeakerCharacterAvatar({
  index,
  name,
  size = 36,
}: {
  index: number;
  name: string;
  size?: number;
}) {
  return <CharacterIllustration variant={index} mood="idle" size={size} label={name} />;
}
