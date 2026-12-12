export function BrandMark({
  size = 28,
  className = '',
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      className={`shrink-0 ${className}`}
      aria-hidden="true"
    >
      {/* Speech-to-Page geometric mark */}
      <path
        d="M12 12C12 8.68629 14.6863 6 18 6H48C51.3137 6 54 8.68629 54 12V38C54 41.3137 51.3137 44 48 44H24L14 54C12.8 55.2 12 54.5 12 52.8V12Z"
        fill="var(--accent)"
      />
      {/* Structured transcript lines in negative space */}
      <rect x="21" y="18" width="24" height="5.5" rx="2.75" fill="var(--on-accent)" />
      <rect x="21" y="27.5" width="16" height="5.5" rx="2.75" fill="var(--on-accent)" />
    </svg>
  );
}

export function TranscriboWordmark({ size = 'md' }: { size?: 'sm' | 'md' }) {
  return (
    <span
      className={`font-bold tracking-[-0.025em] text-primary select-none ${
        size === 'sm' ? 'text-[19px]' : 'text-[21px]'
      }`}
    >
      Transcribo
    </span>
  );
}
