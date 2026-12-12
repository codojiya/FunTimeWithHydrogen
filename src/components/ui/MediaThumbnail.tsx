import { useState } from 'react';
import type { Job } from '@/types';
import { PlatformIcon } from './PlatformIcon';

const failedThumbnailIds = new Set<string>();

export function MediaThumbnail({
  job,
  size = 'md',
  className = '',
}: {
  job: Pick<Job, 'platform' | 'canonical_id' | 'title'>;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const thumbKey = `${job.platform}:${job.canonical_id}`;
  const canTryYoutube =
    job.platform === 'youtube' &&
    Boolean(job.canonical_id) &&
    !failedThumbnailIds.has(thumbKey);

  const [failed, setFailed] = useState(!canTryYoutube);

  const sizeClasses: Record<'xs' | 'sm' | 'md' | 'lg', string> = {
    xs: 'w-8 h-6 rounded-[6px]',
    sm: 'w-12 h-8 rounded-[6px]',
    md: 'w-24 h-[54px] rounded-[7px]',
    lg: 'w-32 h-[72px] rounded-[8px]',
  };

  if (!failed && canTryYoutube) {
    return (
      <div
        className={`relative overflow-hidden bg-surface shrink-0 ${sizeClasses[size]} ${className}`}
      >
        <img
          src={`https://i.ytimg.com/vi/${encodeURIComponent(job.canonical_id)}/mqdefault.jpg`}
          alt=""
          loading="lazy"
          decoding="async"
          onError={() => {
            failedThumbnailIds.add(thumbKey);
            setFailed(true);
          }}
          className="h-full w-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className={`relative flex items-center justify-center overflow-hidden bg-elevated border border-border shrink-0 ${sizeClasses[size]} ${className}`}
      aria-hidden="true"
    >
      <PlatformIcon
        platform={job.platform}
        size={size === 'xs' ? 13 : size === 'sm' ? 16 : 22}
      />
    </div>
  );
}
