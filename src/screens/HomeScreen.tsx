import { useMemo, useState, type FormEvent } from 'react';
import {
  ArrowUp,
  ChevronDown,
  ChevronRight,
  ClipboardPaste,
  Copy,
  ExternalLink,
  FolderOpen,
  ListPlus,
  Loader2,
  Play,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { api } from '@/lib/tauri';
import {
  formatCleanTitle,
  formatDuration,
  formatReadableDate,
  humanizeError,
  platformLabel,
} from '@/lib/format';
import { playSound } from '@/lib/sound';
import { useAppStore } from '@/store/useAppStore';
import { CharacterIllustration } from '@/components/illustrations/Characters';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/Dialog';
import { DropdownMenu } from '@/components/ui/DropdownMenu';
import { MediaThumbnail } from '@/components/ui/MediaThumbnail';
import { PlatformIcon } from '@/components/ui/PlatformIcon';
import type { Job, Platform, StackItem } from '@/types';

function detectQuickPlatform(text: string): Platform | null {
  const lower = text.toLowerCase();
  if (lower.includes('youtube.com/') || lower.includes('youtu.be/')) return 'youtube';
  if (lower.includes('instagram.com/')) return 'instagram';
  return null;
}

export function HomeScreen({
  jobs,
  stackItems,
  onRefresh,
}: {
  jobs: Job[];
  stackItems: StackItem[];
  onRefresh: () => void;
}) {
  const setScreen = useAppStore((s) => s.setScreen);
  const setActiveJobId = useAppStore((s) => s.setActiveJobId);
  const processingJobId = useAppStore((s) => s.processingJobId);
  const setProcessingJobId = useAppStore((s) => s.setProcessingJobId);
  const clearLiveSegments = useAppStore((s) => s.clearLiveSegments);
  const addToast = useAppStore((s) => s.addToast);

  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [failedOpen, setFailedOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Job | null>(null);

  const detectedPlatform = useMemo(() => detectQuickPlatform(input), [input]);

  const completedJobs = useMemo(
    () => jobs.filter((j) => j.status === 'done').slice(0, 8),
    [jobs]
  );
  const failedJobs = useMemo(
    () => jobs.filter((j) => j.status === 'failed' || j.status === 'cancelled').slice(0, 10),
    [jobs]
  );

  const handlePaste = async () => {
    try {
      const clip = await navigator.clipboard.readText();
      if (clip) {
        const trimmed = clip.trim();
        setInput(trimmed);
        playSound(detectQuickPlatform(trimmed) ? 'link-accepted' : 'paste');
      }
    } catch {
      addToast({ type: 'error', title: 'Could not read clipboard' });
    }
  };

  const handleTranscribe = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    const text = input.trim();
    if (!text || busy) return;

    setBusy(true);
    try {
      const parsed = await api.parseLinksFromText(text);
      const valid = parsed.filter((p) => p.valid && p.normalized);
      if (valid.length === 0) {
        playSound('error');
        addToast({
          type: 'error',
          title: 'No supported link found',
          description: 'Paste a YouTube or Instagram video link.',
        });
        return;
      }

      if (valid.length === 1 && stackItems.length === 0) {
        clearLiveSegments();
        const job = await api.startSingleLink(valid[0].normalized!);
        setProcessingJobId(job.id);
        setInput('');
        playSound('start');
        setScreen('processing');
        onRefresh();
      } else {
        const res = await api.addLinksToStack(text, 'paste');
        setInput('');
        if (res.added.length > 0) {
          playSound('link-accepted');
          addToast({
            type: 'success',
            title:
              res.added.length === 1
                ? 'Added to queue'
                : `Added ${res.added.length} videos to queue`,
          });
        } else if (res.duplicates.length > 0) {
          addToast({ type: 'info', title: 'Already in queue' });
        }
        onRefresh();
      }
    } catch (err) {
      playSound('error');
      addToast({ type: 'error', title: humanizeError(String(err)) });
    } finally {
      setBusy(false);
    }
  };

  const handleAddToQueue = async () => {
    const text = input.trim();
    if (!text || busy) return;
    setBusy(true);
    try {
      const res = await api.addLinksToStack(text, 'paste');
      if (res.added.length > 0) {
        setInput('');
        playSound('link-accepted');
        addToast({
          type: 'success',
          title:
            res.added.length === 1
              ? 'Added to queue'
              : `Added ${res.added.length} videos to queue`,
        });
      } else if (res.duplicates.length > 0) {
        addToast({ type: 'info', title: 'Already in queue' });
      } else {
        playSound('error');
        addToast({ type: 'error', title: 'No supported link found' });
      }
      onRefresh();
    } catch (err) {
      playSound('error');
      addToast({ type: 'error', title: humanizeError(String(err)) });
    } finally {
      setBusy(false);
    }
  };

  const handleProcessAll = async () => {
    if (stackItems.length === 0 || busy) return;
    setBusy(true);
    try {
      clearLiveSegments();
      const started = await api.processAllStack();
      if (started.length > 0) {
        setProcessingJobId(started[0].id);
        playSound('start');
        setScreen('processing');
      }
      onRefresh();
    } catch (err) {
      playSound('error');
      addToast({ type: 'error', title: humanizeError(String(err)) });
    } finally {
      setBusy(false);
    }
  };

  const handleCopyTranscript = async (job: Job) => {
    try {
      const detail = await api.getJobDetail(job.id);
      const text = detail.segments.map((s) => s.text).join('\n');
      await navigator.clipboard.writeText(text);
      playSound('copy');
      addToast({ type: 'success', title: 'Transcript copied' });
    } catch {
      addToast({ type: 'error', title: 'Could not copy transcript' });
    }
  };

  const handleRetryJob = async (job: Job) => {
    try {
      clearLiveSegments();
      const started = await api.startSingleLink(job.url);
      setProcessingJobId(started.id);
      playSound('start');
      setScreen('processing');
      onRefresh();
    } catch (err) {
      playSound('error');
      addToast({ type: 'error', title: humanizeError(String(err)) });
    }
  };

  const handleDeleteJob = async (job: Job) => {
    try {
      await api.deleteJobs([job.id], true);
      playSound('delete');
      addToast({ type: 'success', title: 'Transcription removed' });
      onRefresh();
    } catch (err) {
      addToast({ type: 'error', title: String(err) });
    }
  };

  return (
    <div className="mx-auto max-w-[920px] px-10 py-11 space-y-10">
      {/* Primary Link Input Workspace */}
      <section className="space-y-5">
        <div className="flex items-center justify-between gap-4">
          <h1 className="text-[34px] font-semibold tracking-[-0.02em] text-primary leading-tight">
            Transcribe a video
          </h1>
          {processingJobId && (
            <Button variant="secondary" size="md" onClick={() => setScreen('processing')}>
              <Loader2 className="h-4 w-4 animate-spin text-accent" />
              <span>Transcribing now</span>
            </Button>
          )}
        </div>

        <form onSubmit={handleTranscribe} className="space-y-2.5">
          <div
            className={`flex min-h-[58px] items-center gap-3 rounded-[12px] border bg-surface px-4 py-2 transition-colors duration-150 ${
              detectedPlatform
                ? 'border-accent/70'
                : 'border-border focus-within:border-accent'
            }`}
          >
            <div className="flex items-center gap-2 pr-1">
              <PlatformIcon
                platform="youtube"
                size={18}
                monochrome={detectedPlatform === 'instagram'}
              />
              <PlatformIcon
                platform="instagram"
                size={18}
                monochrome={detectedPlatform === 'youtube'}
              />
            </div>

            <input
              id="home-link-input"
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Paste a video link"
              aria-label="Paste a video link"
              className="flex-1 bg-transparent text-[16.5px] font-normal text-primary placeholder:text-muted focus:outline-none"
            />

            <button
              type="button"
              onClick={handlePaste}
              title="Paste from clipboard"
              className="inline-flex h-9 items-center gap-1.5 rounded-[8px] px-3 text-[14px] font-medium text-secondary hover:bg-hover hover:text-primary transition-colors"
            >
              <ClipboardPaste className="h-4 w-4" />
              <span>Paste</span>
            </button>

            {input.trim() && (
              <button
                type="button"
                onClick={handleAddToQueue}
                disabled={busy}
                title="Add to queue"
                className="inline-flex h-9 items-center gap-1.5 rounded-[8px] px-3 text-[14px] font-medium text-secondary hover:bg-hover hover:text-primary transition-colors"
              >
                <ListPlus className="h-4 w-4" />
                <span>Queue</span>
              </button>
            )}

            <Button type="submit" variant="primary" size="md" disabled={busy || !input.trim()}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Transcribe'}
            </Button>
          </div>

          {detectedPlatform && (
            <div className="flex items-center gap-2 px-1 text-[13.5px] text-secondary animate-view-enter">
              <PlatformIcon platform={detectedPlatform} size={14} />
              <span>{platformLabel(detectedPlatform)} link detected — ready to transcribe</span>
            </div>
          )}
        </form>
      </section>

      {/* Queued Links */}
      {stackItems.length > 0 && (
        <section className="rounded-[10px] border border-border bg-surface p-5 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="text-[17px] font-semibold text-primary">
              Up next ({stackItems.length})
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={async () => {
                  await api.clearStack();
                  playSound('delete');
                  onRefresh();
                }}
              >
                Clear
              </Button>
              <Button variant="primary" size="sm" onClick={handleProcessAll} disabled={busy}>
                <Play className="h-3.5 w-3.5" />
                <span>Transcribe all</span>
              </Button>
            </div>
          </div>

          <div className="divide-y divide-border">
            {stackItems.map((item, idx) => (
              <div key={item.id} className="flex items-center gap-3 py-3">
                <PlatformIcon platform={item.platform} size={17} />
                <div className="flex-1 min-w-0">
                  <div className="truncate text-[15px] font-medium text-primary">
                    {item.title?.trim() || `${platformLabel(item.platform)} video`}
                  </div>
                  <div className="truncate text-[13px] text-muted">{item.url}</div>
                </div>
                {idx > 0 && (
                  <button
                    type="button"
                    title="Move to front"
                    onClick={async () => {
                      await api.moveStackItemToFront(item.id);
                      onRefresh();
                    }}
                    className="rounded-[6px] p-1.5 text-muted hover:bg-hover hover:text-primary transition-colors"
                  >
                    <ArrowUp className="h-4 w-4" />
                  </button>
                )}
                <button
                  type="button"
                  title="Remove from queue"
                  onClick={async () => {
                    await api.removeStackItem(item.id);
                    playSound('delete');
                    onRefresh();
                  }}
                  className="rounded-[6px] p-1.5 text-muted hover:bg-hover hover:text-danger transition-colors"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Empty Workspace Composition (no giant bordered card!) OR Populated Recent List */}
      {completedJobs.length === 0 ? (
        <section className="flex flex-col items-center justify-center py-12 text-center">
          <CharacterIllustration
            variant={0}
            mood={detectedPlatform ? 'ready' : 'curious'}
            size={128}
            label="Transcribo character waiting for a video link"
          />
          <p className="mt-4 font-hand text-[28px] leading-snug text-primary">
            {detectedPlatform
              ? `Ready when you are!`
              : `Drop a link above and I'll write it down.`}
          </p>
          <p className="mt-1 text-[14.5px] text-secondary">
            Supports YouTube and Instagram videos, saved privately on your computer.
          </p>
        </section>
      ) : (
        <section className="space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="text-[20px] font-semibold text-primary">Recent</h2>
            {jobs.length > 8 && (
              <button
                type="button"
                onClick={() => {
                  playSound('nav');
                  setScreen('library');
                }}
                className="text-[14px] font-medium text-accent hover:text-accent-hover transition-colors"
              >
                View all in Library
              </button>
            )}
          </div>

          <div className="divide-y divide-border rounded-[10px] border border-border bg-surface">
            {completedJobs.map((job) => {
              const title = formatCleanTitle(job);
              const duration = formatDuration(job.duration_seconds);
              const date = formatReadableDate(job.created_at);
              return (
                <div
                  key={job.id}
                  onClick={() => {
                    playSound('nav');
                    setActiveJobId(job.id);
                    setScreen('job');
                  }}
                  className="group flex cursor-pointer items-center gap-4 px-4 py-3.5 hover:bg-hover transition-colors duration-100 first:rounded-t-[10px] last:rounded-b-[10px]"
                >
                  <MediaThumbnail job={job} size="md" />
                  <div className="flex-1 min-w-0">
                    <div className="truncate text-[16.5px] font-medium text-primary leading-snug">
                      {title}
                    </div>
                    <div className="mt-1 flex items-center gap-2 text-[13.5px] text-secondary">
                      <PlatformIcon platform={job.platform} size={14} />
                      <span>{platformLabel(job.platform)}</span>
                      {duration !== '—' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{duration}</span>
                        </>
                      )}
                      {date && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{date}</span>
                        </>
                      )}
                    </div>
                  </div>
                  <DropdownMenu
                    ariaLabel={`Actions for ${title}`}
                    actions={[
                      {
                        label: 'Open transcript',
                        onClick: () => {
                          setActiveJobId(job.id);
                          setScreen('job');
                        },
                      },
                      {
                        label: 'Copy transcript',
                        icon: <Copy className="h-3.5 w-3.5" />,
                        onClick: () => void handleCopyTranscript(job),
                      },
                      {
                        label: 'Open original video',
                        icon: <ExternalLink className="h-3.5 w-3.5" />,
                        onClick: () => void api.openExternalUrl(job.url),
                      },
                      {
                        label: 'Open folder',
                        icon: <FolderOpen className="h-3.5 w-3.5" />,
                        disabled: !job.folder_path,
                        onClick: () => void api.openJobFolder(job.folder_path),
                      },
                      {
                        label: 'Delete',
                        icon: <Trash2 className="h-3.5 w-3.5" />,
                        destructive: true,
                        separatorBefore: true,
                        onClick: () => setDeleteTarget(job),
                      },
                    ]}
                  />
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Restrained Failed Activity Disclosure */}
      {failedJobs.length > 0 && (
        <section className="pt-1">
          <button
            type="button"
            onClick={() => setFailedOpen((v) => !v)}
            className="inline-flex items-center gap-2 text-[14px] font-medium text-secondary hover:text-primary transition-colors"
          >
            {failedOpen ? (
              <ChevronDown className="h-4 w-4" />
            ) : (
              <ChevronRight className="h-4 w-4" />
            )}
            <span>{failedJobs.length} incomplete</span>
          </button>

          {failedOpen && (
            <div className="mt-2.5 divide-y divide-border rounded-[10px] border border-border bg-surface">
              {failedJobs.map((job) => (
                <div key={job.id} className="flex items-center gap-3.5 px-4 py-3.5">
                  <CharacterIllustration variant={4} mood="oops" size={42} />
                  <div className="flex-1 min-w-0">
                    <div className="truncate text-[15.5px] font-medium text-primary">
                      {formatCleanTitle(job)}
                    </div>
                    <div className="mt-0.5 text-[13.5px] text-secondary">
                      {humanizeError(job.error_message)}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <Button variant="ghost" size="sm" onClick={() => setScreen('help')}>
                      View details
                    </Button>
                    <Button variant="secondary" size="sm" onClick={() => void handleRetryJob(job)}>
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Retry</span>
                    </Button>
                    <button
                      type="button"
                      title="Delete"
                      aria-label="Delete failed item"
                      onClick={() => void handleDeleteJob(job)}
                      className="rounded-[6px] p-1.5 text-muted hover:bg-hover hover:text-danger transition-colors"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Delete transcription?"
        description={
          deleteTarget
            ? `"${formatCleanTitle(deleteTarget)}" and its saved transcript files will be removed.`
            : ''
        }
        confirmLabel="Delete"
        destructive
        onConfirm={() => {
          if (deleteTarget) void handleDeleteJob(deleteTarget);
        }}
      />
    </div>
  );
}
