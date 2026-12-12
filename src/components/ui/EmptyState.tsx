import type { ReactNode } from 'react';
import { CharacterIllustration, type CharacterMood } from '@/components/illustrations/Characters';

export function EmptyState({
  title,
  description,
  action,
  characterVariant = 0,
  characterMood = 'idle',
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  characterVariant?: number;
  characterMood?: CharacterMood;
}) {
  return (
    <div className="flex flex-col items-center justify-center py-14 px-6 text-center">
      <CharacterIllustration variant={characterVariant} mood={characterMood} size={108} />
      <h3 className="mt-4 font-hand text-[28px] font-medium leading-snug text-primary">{title}</h3>
      {description && (
        <p className="mt-1.5 max-w-sm text-[14.5px] leading-relaxed text-secondary">{description}</p>
      )}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
