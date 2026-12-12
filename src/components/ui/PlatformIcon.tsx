import type { Platform } from '@/types';

export function PlatformIcon({
  platform,
  size = 16,
  monochrome = false,
}: {
  platform: Platform | string;
  size?: number;
  monochrome?: boolean;
}) {
  if (platform === 'instagram') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        className="shrink-0"
        aria-label="Instagram"
      >
        <rect
          x="3"
          y="3"
          width="18"
          height="18"
          rx="5"
          stroke={monochrome ? 'currentColor' : 'var(--instagram)'}
          strokeWidth="2"
        />
        <circle
          cx="12"
          cy="12"
          r="4"
          stroke={monochrome ? 'currentColor' : 'var(--instagram)'}
          strokeWidth="2"
        />
        <circle
          cx="17.2"
          cy="6.8"
          r="1.2"
          fill={monochrome ? 'currentColor' : 'var(--instagram)'}
        />
      </svg>
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className="shrink-0"
      aria-label="YouTube"
    >
      <rect
        x="2.5"
        y="5"
        width="19"
        height="14"
        rx="4"
        fill={monochrome ? 'currentColor' : 'var(--youtube)'}
      />
      <path d="M10 9.2L15.5 12L10 14.8V9.2Z" fill="#FFFFFF" />
    </svg>
  );
}
