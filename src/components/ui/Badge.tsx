import React from 'react';
import type { Platform } from '@/types';

export function PlatformChip({ platform }: { platform: Platform }) {
  if (platform === 'youtube') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-secondary">
        <span className="w-2 h-2 rounded-full bg-youtube shrink-0" />
        YouTube
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-secondary">
      <span className="w-2 h-2 rounded-full bg-instagram shrink-0" />
      Instagram
    </span>
  );
}

export function FilterPill({
  active,
  onClick,
  children,
}: {
  active?: boolean;
  onClick?: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`px-3 py-1 rounded-md text-[13px] font-medium transition-colors duration-100 ease-native border ${
        active
          ? 'bg-selected text-primary border-border-strong'
          : 'bg-transparent text-secondary border-border hover:text-primary hover:bg-hover'
      }`}
    >
      {children}
    </button>
  );
}

export function Chip({
  tone = 'neutral',
  children,
}: {
  tone?: 'neutral' | 'success' | 'warning' | 'danger' | 'accent';
  children: React.ReactNode;
}) {
  const styles = {
    neutral: 'bg-elevated text-secondary border-border',
    success: 'bg-success/10 text-success border-success/25',
    warning: 'bg-warning/10 text-warning border-warning/25',
    danger: 'bg-danger/10 text-danger border-danger/25',
    accent: 'bg-accent-subtle text-accent border-accent/25',
  };
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium border ${styles[tone]}`}
    >
      {children}
    </span>
  );
}
