export function ProgressBar({
  value,
  indeterminate = false,
  className = '',
}: {
  value: number;
  indeterminate?: boolean;
  className?: string;
}) {
  const clamped = Math.min(100, Math.max(0, value));
  return (
    <div
      className={`h-1.5 w-full overflow-hidden rounded-full bg-hover ${className}`}
      role="progressbar"
      aria-valuenow={indeterminate ? undefined : Math.round(clamped)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      {indeterminate ? (
        <div className="h-full w-1/3 rounded-full bg-accent animate-pulse" />
      ) : (
        <div
          className="h-full rounded-full bg-accent transition-[width] duration-200 ease-native"
          style={{ width: `${clamped}%` }}
        />
      )}
    </div>
  );
}
