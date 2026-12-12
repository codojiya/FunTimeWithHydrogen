export function ProgressBar({
  percent,
  indeterminate = false,
  label,
  eta,
}: {
  percent: number;
  indeterminate?: boolean;
  label?: string;
  eta?: string | null;
}) {
  const clamped = Math.max(0, Math.min(100, percent));

  return (
    <div className="w-full">
      {(label || eta) && (
        <div className="flex items-center justify-between text-[12px] text-secondary mb-1.5">
          <span>{label}</span>
          {eta && <span className="text-muted">{eta}</span>}
        </div>
      )}
      <div className="w-full h-2 rounded-full bg-elevated overflow-hidden">
        {indeterminate ? (
          <div className="h-full w-1/3 rounded-full bg-accent animate-pulse" />
        ) : (
          <div
            className="h-full rounded-full bg-accent transition-[width] duration-200 ease-out"
            style={{ width: `${clamped}%` }}
          />
        )}
      </div>
    </div>
  );
}
