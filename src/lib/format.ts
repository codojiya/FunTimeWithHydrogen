import type { Job, Platform, ProcessingStage } from '@/types';

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '—';
  const total = Math.round(seconds);
  if (total < 60) {
    return `${total} sec`;
  }
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return mins > 0 ? `${hrs} hr ${mins} min` : `${hrs} hr`;
  }
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatTimestamp(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  }
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

export function formatReadableDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const target = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const diffDays = Math.round((today.getTime() - target.getTime()) / 86400000);

  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  return d.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric',
  });
}

export function formatFullHeadingDate(year: number, monthIndex: number, day: number): string {
  const d = new Date(year, monthIndex, day);
  return d.toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
}

export function platformLabel(platform: Platform | string): string {
  return platform === 'instagram' ? 'Instagram' : 'YouTube';
}

export function formatLanguageLabel(code: string): string {
  const c = (code || '').toLowerCase();
  if (c === 'en') return 'English';
  if (c === 'hi') return 'Hindi';
  if (c === 'auto' || !c) return 'Auto-detect';
  return code.toUpperCase();
}

export function formatSpeakerCount(count: number): string {
  if (!count || count <= 0) return '';
  return count === 1 ? '1 speaker' : `${count} speakers`;
}

/**
 * Produces a clean, human-readable title without exposing raw platform IDs
 * or hashtag clutter in primary headings.
 */
export function formatCleanTitle(job: Pick<Job, 'title' | 'platform'>): string {
  const raw = (job.title || '').trim();
  const isRawId =
    !raw ||
    /^(YOUTUBE|INSTAGRAM)\s*\([^)]+\)$/i.test(raw) ||
    /^[A-Za-z0-9_-]{8,16}$/.test(raw);
  if (isRawId) {
    return job.platform === 'instagram' ? 'Instagram reel' : 'YouTube video';
  }
  // Strip trailing hashtag clusters (#tag #tag) for cleaner primary display
  const withoutTrailingTags = raw.replace(/(?:\s+#[\w\u0900-\u097F]+)+\s*$/g, '').trim();
  return withoutTrailingTags || raw;
}

export function extractHashtags(title: string): string[] {
  const matches = (title || '').match(/#[\w\u0900-\u097F]+/g);
  return matches ? Array.from(new Set(matches)) : [];
}

export function humanizeError(rawError: string | null | undefined): string {
  const err = (rawError || '').toLowerCase();
  if (!err) return "Couldn't finish transcription.";

  if (err.includes('requested format is not available') || err.includes('requested content is not available')) {
    return 'This video could not be downloaded.';
  }
  if (err.includes('login required') || err.includes('sign in') || err.includes('rate-limit')) {
    return 'This video may require you to sign in.';
  }
  if (err.includes('dpapi') || err.includes('cookie database') || err.includes('could not copy')) {
    return 'Browser access could not be completed.';
  }
  if (err.includes('cublas') || err.includes('cudnn') || err.includes('cuda')) {
    return 'GPU acceleration is unavailable.';
  }
  if (err.includes('python runtime not found') || err.includes('no module named')) {
    return 'The local speech runtime is missing or incomplete.';
  }
  if (err.includes('ffmpeg')) {
    return 'Audio preparation tools could not be found.';
  }
  if (err.includes('403') || err.includes('forbidden')) {
    return 'Download was blocked temporarily. Please retry.';
  }
  if (err.includes('timed out') || err.includes('connection') || err.includes('network') || err.includes('urlopen')) {
    return 'The download was interrupted.';
  }
  if (err.includes('cancelled')) {
    return 'Transcription was stopped.';
  }
  return "Couldn't finish transcription.";
}

export const PROCESSING_STAGE_LABELS: Record<ProcessingStage, string> = {
  download: 'Getting your video',
  audio: 'Preparing audio',
  transcribe: 'Transcribing',
  speakers: 'Identifying speakers',
  summary: 'Writing summary',
  save: 'Saving transcript',
};
