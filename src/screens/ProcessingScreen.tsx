import { useEffect, useState } from 'react';
import {
  Download,
  Volume2,
  FileText,
  Users,
  Sparkles,
  Save,
  XCircle,
  ExternalLink,
  AlertCircle,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Stepper } from '@/components/ui/Stepper';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { AvatarStack, SpeakerAvatar } from '@/components/ui/Avatar';
import { api, isTauri } from '@/lib/tauri';
import { useAppStore } from '@/store/useAppStore';
import type { Job, ProcessingStage } from '@/types';

const STAGES: { id: ProcessingStage; label: string; icon: React.ReactNode }[] = [
  { id: 'download', label: 'Download', icon: <Download className="w-4 h-4" /> },
  { id: 'audio', label: 'Audio', icon: <Volume2 className="w-4 h-4" /> },
  { id: 'transcribe', label: 'Transcribe', icon: <FileText className="w-4 h-4" /> },
  { id: 'speakers', label: 'Speakers', icon: <Users className="w-4 h-4" /> },
  { id: 'summary', label: 'Summary', icon: <Sparkles className="w-4 h-4" /> },
  { id: 'save', label: 'Save', icon: <Save className="w-4 h-4" /> },
];

export function ProcessingScreen({ jobs }: { jobs: Job[] }) {
  const processingJobId = useAppStore((s) => s.processingJobId);
  const progress = useAppStore((s) => s.processingProgress);
  const liveSegments = useAppStore((s) => s.liveSegments);
  const setScreen = useAppStore((s) => s.setScreen);
  const setActiveJobId = useAppStore((s) => s.setActiveJobId);
  const addToast = useAppStore((s) => s.addToast);

  const [elapsed, setElapsed] = useState(0);

  const job = jobs.find((j) => j.id === processingJobId) ?? null;
  const activeStage = progress?.stage ?? job?.stage ?? 'download';
  const stageIndex = STAGES.findIndex((s) => s.id === activeStage);
  const completedIds = STAGES.slice(0, Math.max(0, stageIndex)).map((s) => s.id);
  const isFinished = job?.status === 'done';
  const isFailed = job?.status === 'failed';

  useEffect(() => {
    if (isFinished || isFailed) return;
    const t = setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => clearInterval(t);
  }, [isFinished, isFailed]);

  const detectedSpeakers = Array.from(
    new Set(liveSegments.map((s) => s.speaker_label))
  );

  const handleCancel = async () => {
    if (!processingJobId || !isTauri()) return;
    await api.cancelJob(processingJobId, false);
    addToast({ type: 'info', title: 'Job cancelled' });
    setScreen('home');
  };

  return (
    <div className="h-full flex flex-col justify-between">
      <div>
        <Stepper
          steps={STAGES}
          activeId={activeStage}
          completedIds={isFinished ? STAGES.map((s) => s.id) : completedIds}
        />

        <div className="p-6 max-w-4xl mx-auto space-y-5">
          {isFailed && (
            <div className="p-4 rounded-lg border border-danger/40 bg-danger/10 flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-danger shrink-0 mt-0.5" />
              <div className="min-w-0 flex-1 space-y-1">
                <div className="text-[14px] font-semibold text-danger">
                  Processing failed
                </div>
                <p className="text-[13px] text-primary break-words">
                  {job?.error_message ?? 'Unknown error occurred in speech engine.'}
                </p>
                <div className="pt-2 flex gap-2">
                  <Button size="sm" variant="secondary" onClick={() => setScreen('help')}>
                    View logs
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setScreen('home')}>
                    Back to Home
                  </Button>
                </div>
              </div>
            </div>
          )}

          <Card className="p-5 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h1 className="text-[18px] font-semibold text-primary capitalize">
                  {isFailed
                    ? 'Failed'
                    : isFinished
                    ? 'Completed'
                    : `${activeStage}`}
                </h1>
                <p className="text-[13px] text-secondary mt-0.5">
                  {job?.title ?? 'Preparing job...'}
                </p>
              </div>
              {detectedSpeakers.length > 0 && (
                <div className="flex items-center gap-2">
                  <span className="text-[12px] text-muted">Speakers:</span>
                  <AvatarStack names={detectedSpeakers} />
                </div>
              )}
            </div>

            <ProgressBar
              percent={isFinished ? 100 : isFailed ? 0 : progress?.percent ?? 10}
              label={`Stage ${Math.max(1, stageIndex + 1)} of 6`}
              eta={
                progress?.eta_s != null && !isFinished && !isFailed
                  ? `~${progress.eta_s}s remaining`
                  : undefined
              }
            />
          </Card>

          <Card className="p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-[14px] font-semibold text-primary">
                Live transcript
              </h2>
              <span className="text-[12px] text-muted tabular-nums">
                {liveSegments.length} segments
              </span>
            </div>

            {liveSegments.length === 0 ? (
              <p className="text-[13px] text-muted py-6 text-center">
                {isFailed
                  ? 'No speech segments were produced.'
                  : 'Waiting for speech segments...'}
              </p>
            ) : (
              <div className="max-h-[340px] overflow-y-auto space-y-2.5 pr-2">
                {liveSegments.map((seg, i) => (
                  <div
                    key={`${seg.start_seconds}-${i}`}
                    className="flex items-start gap-3 text-[13px]"
                  >
                    <SpeakerAvatar name={seg.speaker_label} size="sm" />
                    <div className="flex-1 min-w-0">
                      <span className="font-medium text-primary mr-2">
                        {seg.speaker_label}
                      </span>
                      <span className="text-muted text-[11px] mr-2 tabular-nums">
                        {Math.floor(seg.start_seconds)}s
                      </span>
                      <span className="text-secondary devanagari">{seg.text}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>

      <footer className="border-t border-border bg-surface px-6 py-3 flex items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <span className="text-[13px] font-medium text-secondary whitespace-nowrap tabular-nums">
            Step {Math.max(1, stageIndex + 1)} of 6
          </span>
          <div className="w-32 hidden sm:block">
            <ProgressBar percent={isFinished ? 100 : ((stageIndex + 1) / 6) * 100} />
          </div>
          <span className="text-[12px] text-muted truncate tabular-nums">
            Elapsed: {elapsed}s
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!isFinished && !isFailed && (
            <Button variant="secondary" size="sm" onClick={handleCancel}>
              <XCircle className="w-4 h-4" />
              Cancel
            </Button>
          )}
          <Button
            size="sm"
            disabled={!isFinished}
            onClick={() => {
              if (job) {
                setActiveJobId(job.id);
                setScreen('job');
              }
            }}
          >
            <ExternalLink className="w-4 h-4" />
            {isFinished ? 'Open transcript' : 'Open when done'}
          </Button>
        </div>
      </footer>
    </div>
  );
}
