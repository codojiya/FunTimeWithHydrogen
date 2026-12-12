import { Check, RotateCcw, SkipForward, Square } from 'lucide-react';
import { api } from '@/lib/tauri';
import {
  formatCleanTitle,
  formatTimestamp,
  humanizeError,
  PROCESSING_STAGE_LABELS,
} from '@/lib/format';
import { playSound } from '@/lib/sound';
import { useAppStore } from '@/store/useAppStore';
import { CharacterPortrait, type CharacterMood } from '@/components/illustrations/Characters';
import { Button } from '@/components/ui/Button';
import { ProgressBar } from '@/components/ui/ProgressBar';
import type { AppSettings, Job, ProcessingStage, StackItem } from '@/types';

export function ProcessingScreen({
  jobs,
  stackItems,
  settings,
  onRefresh,
}: {
  jobs: Job[];
  stackItems: StackItem[];
  settings: AppSettings;
  onRefresh: () => void;
}) {
  const setScreen = useAppStore((s) => s.setScreen);
  const processingJobId = useAppStore((s) => s.processingJobId);
  const setProcessingJobId = useAppStore((s) => s.setProcessingJobId);
  const progress = useAppStore((s) => s.processingProgress);
  const liveSegments = useAppStore((s) => s.liveSegments);
  const clearLiveSegments = useAppStore((s) => s.clearLiveSegments);
  const addToast = useAppStore((s) => s.addToast);

  const activeJob = jobs.find((j) => j.id === processingJobId) ?? jobs[0];
  const currentStage: ProcessingStage = progress?.stage ?? activeJob?.stage ?? 'download';
  const isFailed = activeJob?.status === 'failed';
  const isDone = activeJob?.status === 'done';

  // Show only stages applicable to the current configuration
  const stages: ProcessingStage[] = ['download', 'audio', 'transcribe'];
  if (settings.diarization_enabled) stages.push('speakers');
  if (settings.summary_enabled) stages.push('summary');
  stages.push('save');

  const currentIdx = Math.max(0, stages.indexOf(currentStage));
  const hasKnownPercent = Boolean(progress && progress.percent > 0 && progress.percent <= 100);

  const mood: CharacterMood = isFailed
    ? 'oops'
    : isDone
      ? 'happy'
      : 'listening';

  const handleCancel = async (skipOnly: boolean) => {
    if (!processingJobId) {
      setScreen('home');
      return;
    }
    try {
      await api.cancelJob(processingJobId, skipOnly);
      if (!skipOnly) {
        setProcessingJobId(null);
        setScreen('home');
      }
      onRefresh();
    } catch (err) {
      addToast({ type: 'error', title: humanizeError(String(err)) });
    }
  };

  const handleRetry = async () => {
    if (!activeJob) return;
    try {
      clearLiveSegments();
      const started = await api.startSingleLink(activeJob.url);
      setProcessingJobId(started.id);
      playSound('start');
      onRefresh();
    } catch (err) {
      playSound('error');
      addToast({ type: 'error', title: humanizeError(String(err)) });
    }
  };

  return (
    <div className="mx-auto max-w-[760px] px-8 py-10 space-y-8">
      {/* Header */}
      <div className="flex items-center gap-4">
        <CharacterPortrait variant={0} mood={mood} size={64} />
        <div className="flex-1 min-w-0">
          <h1 className="truncate text-[24px] font-semibold text-primary">
            {isFailed
              ? "Couldn't finish transcription"
              : activeJob
                ? formatCleanTitle(activeJob)
                : 'Preparing transcription'}
          </h1>
          <p className="mt-1 text-[14.5px] text-secondary">
            {isFailed
              ? humanizeError(activeJob?.error_message)
              : PROCESSING_STAGE_LABELS[currentStage]}
          </p>
        </div>
      </div>

      {/* Progress & Stage List */}
      {!isFailed ? (
        <div className="rounded-[10px] border border-border bg-surface p-5 space-y-5">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-[13.5px]">
              <span className="font-medium text-primary">
                {PROCESSING_STAGE_LABELS[currentStage]}
              </span>
              {hasKnownPercent && (
                <span className="tabular-nums text-secondary">
                  {Math.round(progress!.percent)}%
                </span>
              )}
            </div>
            <ProgressBar
              value={progress?.percent ?? 0}
              indeterminate={!hasKnownPercent && !isDone}
            />
          </div>

          <div className="space-y-2">
            {stages.map((stage, idx) => {
              const completed = idx < currentIdx || isDone;
              const active = idx === currentIdx && !isDone;
              return (
                <div
                  key={stage}
                  className={`flex items-center gap-3 text-[14px] ${
                    active
                      ? 'font-medium text-primary'
                      : completed
                        ? 'text-secondary'
                        : 'text-muted'
                  }`}
                >
                  <span
                    className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] ${
                      completed
                        ? 'bg-success/20 text-success'
                        : active
                          ? 'bg-accent-subtle text-accent'
                          : 'bg-hover text-muted'
                    }`}
                  >
                    {completed ? <Check className="h-3 w-3" /> : idx + 1}
                  </span>
                  <span>{PROCESSING_STAGE_LABELS[stage]}</span>
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-1">
            {stackItems.length > 0 && (
              <Button variant="secondary" size="sm" onClick={() => void handleCancel(true)}>
                <SkipForward className="h-3.5 w-3.5" />
                <span>Skip to next</span>
              </Button>
            )}
            <Button variant="ghost" size="sm" onClick={() => void handleCancel(false)}>
              <Square className="h-3.5 w-3.5" />
              <span>Stop</span>
            </Button>
          </div>
        </div>
      ) : (
        <div className="rounded-[10px] border border-border bg-surface p-5 flex flex-wrap items-center justify-between gap-3">
          <div className="text-[14px] text-secondary">
            Technical details are saved in Help &amp; Diagnostics.
          </div>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={() => setScreen('help')}>
              View details
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setScreen('home')}>
              Back to Home
            </Button>
            <Button variant="primary" size="sm" onClick={() => void handleRetry()}>
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Retry</span>
            </Button>
          </div>
        </div>
      )}

      {/* Live Transcript Preview */}
      {liveSegments.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-[16px] font-semibold text-primary">Live transcript</h2>
          <div className="max-h-[340px] overflow-y-auto rounded-[10px] border border-border bg-surface p-5 space-y-3">
            {liveSegments.map((seg, i) => (
              <div key={`${seg.id}-${i}`} className="flex gap-3 text-[15.5px] leading-relaxed">
                <span className="shrink-0 pt-0.5 text-[12.5px] text-muted tabular-nums">
                  {formatTimestamp(seg.start_seconds)}
                </span>
                <p className="m-0 text-primary devanagari">{seg.text}</p>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
