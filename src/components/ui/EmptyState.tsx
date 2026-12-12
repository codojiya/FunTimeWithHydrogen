import React from 'react';

export function EmptyState({
  icon,
  title,
  body,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  body: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-12 px-6 border border-dashed border-border rounded-xl bg-card/40">
      <div className="w-12 h-12 rounded-full bg-elevated flex items-center justify-center text-secondary mb-3">
        {icon}
      </div>
      <h3 className="text-[16px] font-semibold text-primary">{title}</h3>
      <p className="text-[13px] text-secondary mt-1 max-w-md">{body}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Skeleton({ className = '' }: { className?: string }) {
  return (
    <div className={`animate-pulse rounded-lg bg-elevated ${className}`} />
  );
}
