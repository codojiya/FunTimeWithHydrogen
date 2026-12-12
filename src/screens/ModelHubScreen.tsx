import { useEffect, useState } from 'react';
import { ChevronDown, ChevronRight, Download, KeyRound, Pause, RotateCcw, Trash2, X } from 'lucide-react';
import { api } from '@/lib/tauri';
import { playSound } from '@/lib/sound';
import { useAppStore } from '@/store/useAppStore';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/Dialog';
import { ProgressBar } from '@/components/ui/ProgressBar';
import type { HardwareInfo, ModelEntry } from '@/types';

const PURPOSE_LABELS: Record<string, string> = {
  'whisper-tiny': 'Fastest',
  'whisper-base': 'Lightweight',
  'whisper-small': 'Balanced',
  'whisper-medium': 'Higher accuracy',
  'whisper-large-v3-turbo': 'Best accuracy',
  'pyannote-3.1': 'Separates speakers',
  'qwen2.5:1.5b': 'Quick summaries',
  'qwen2.5:3b': 'Balanced summaries',
  'qwen2.5:7b': 'Detailed summaries',
};

function formatSizeMb(mb: number): string {
  if (mb >= 1000) return `${(mb / 1024).toFixed(2)} GB`;
  return `${mb} MB`;
}

export function ModelHubScreen({
  models,
  hardware,
  onRefresh,
}: {
  models: ModelEntry[];
  hardware: HardwareInfo | null;
  onRefresh: () => void;
}) {
  const addToast = useAppStore((s) => s.addToast);

  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [hasHfToken, setHasHfToken] = useState(false);
  const [hfTokenInput, setHfTokenInput] = useState('');
  const [ollamaRunning, setOllamaRunning] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ModelEntry | null>(null);

  useEffect(() => {
    void api.hasHfToken().then(setHasHfToken).catch(() => {});
    void api
      .checkOllamaStatus()
      .then((res) => setOllamaRunning(res.running))
      .catch(() => {});
  }, []);

  const speechModels = models.filter((m) => m.category === 'speech');
  const activeSpeech = speechModels.find((m) => m.active);
  const diarizationModels = models.filter((m) => m.category === 'diarization');
  const summaryModels = models.filter((m) => m.category === 'summary');

  const handleDownload = async (model: ModelEntry) => {
    try {
      await api.downloadModel(model.id);
      playSound('start');
      onRefresh();
    } catch (err) {
      playSound('error');
      addToast({ type: 'error', title: 'Could not start download', description: String(err) });
    }
  };

  const handleActivate = async (model: ModelEntry) => {
    try {
      await api.setActiveModel(model.id);
      playSound('activate');
      addToast({ type: 'success', title: `${model.display_name} selected` });
      onRefresh();
    } catch (err) {
      addToast({ type: 'error', title: String(err) });
    }
  };

  const handleSaveHf = async () => {
    if (!hfTokenInput.trim()) return;
    try {
      await api.saveHfToken(hfTokenInput.trim());
      setHasHfToken(true);
      setHfTokenInput('');
      playSound('activate');
      addToast({ type: 'success', title: 'Hugging Face token saved' });
    } catch (err) {
      addToast({ type: 'error', title: String(err) });
    }
  };

  const renderModelRow = (model: ModelEntry) => {
    const isExpanded = expandedId === model.id;
    const isDownloading = model.status === 'downloading';
    const isInstalled = model.status === 'installed';
    const isFailed = model.status === 'failed';
    const purpose = PURPOSE_LABELS[model.id] ?? '';

    return (
      <div key={model.id} className="px-4 py-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-[200px] flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[15px] font-medium text-primary">
                {model.display_name}
              </span>
              {model.active && (
                <span className="rounded-[5px] bg-accent-subtle px-2 py-0.5 text-[11.5px] font-medium text-accent">
                  In use
                </span>
              )}
              {!model.active && model.recommended && (
                <span className="text-[12px] text-secondary">Recommended</span>
              )}
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[13px] text-secondary">
              {purpose && <span>{purpose}</span>}
              {purpose && <span aria-hidden="true">·</span>}
              <span className="tabular-nums">{formatSizeMb(model.disk_size_mb)}</span>
              {isInstalled && !model.active && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-success">Installed</span>
                </>
              )}
              {isFailed && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-danger">Download paused</span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setExpandedId(isExpanded ? null : model.id)}
              className="inline-flex items-center gap-1 rounded-[6px] px-2 py-1 text-[12.5px] text-muted hover:bg-hover hover:text-primary transition-colors"
            >
              {isExpanded ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" />
              )}
              <span>Details</span>
            </button>

            {isDownloading ? (
              <>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => void api.pauseModelDownload(model.id).then(onRefresh)}
                >
                  <Pause className="h-3.5 w-3.5" />
                  <span>Pause</span>
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => void api.cancelModelDownload(model.id).then(onRefresh)}
                >
                  <X className="h-3.5 w-3.5" />
                </Button>
              </>
            ) : isInstalled ? (
              <>
                {!model.active && (
                  <Button variant="secondary" size="sm" onClick={() => void handleActivate(model)}>
                    Use
                  </Button>
                )}
                {!model.active && model.source.type !== 'ollama' && (
                  <button
                    type="button"
                    title="Remove model"
                    aria-label={`Remove ${model.display_name}`}
                    onClick={() => setDeleteTarget(model)}
                    className="rounded-[6px] p-1.5 text-muted hover:bg-hover hover:text-danger transition-colors"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </>
            ) : isFailed ? (
              <Button variant="secondary" size="sm" onClick={() => void handleDownload(model)}>
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Retry</span>
              </Button>
            ) : (
              <Button variant="secondary" size="sm" onClick={() => void handleDownload(model)}>
                <Download className="h-3.5 w-3.5" />
                <span>Download</span>
              </Button>
            )}
          </div>
        </div>

        {isDownloading && (
          <div className="space-y-1">
            <ProgressBar value={model.progress_percent} />
            <div className="flex justify-between text-[12px] text-muted tabular-nums">
              <span>{Math.round(model.progress_percent)}%</span>
              {model.speed_mbps > 0 && <span>{model.speed_mbps.toFixed(1)} MB/s</span>}
            </div>
          </div>
        )}

        {isExpanded && (
          <div className="rounded-[8px] bg-canvas/70 px-3.5 py-2.5 text-[13px] text-secondary space-y-1">
            <div>{model.description}</div>
            <div className="text-[12.5px] text-muted">
              Requires {model.min_ram_gb} GB RAM
              {model.min_vram_gb > 0 ? ` · ${model.min_vram_gb} GB VRAM for GPU` : ''}
              {' · '}Languages: {model.languages.join(', ').toUpperCase()}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="mx-auto max-w-[820px] px-8 py-9 space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-baseline justify-between gap-4">
        <h1 className="text-[29px] font-semibold tracking-[-0.015em] text-primary">Models</h1>
        {hardware && (
          <span className="text-[13.5px] text-secondary tabular-nums">
            {hardware.disk_free_gb.toFixed(1)} GB free on disk
          </span>
        )}
      </div>

      {/* Currently in use */}
      {activeSpeech && (
        <section className="rounded-[10px] border border-border bg-surface px-4 py-3.5 flex items-center justify-between gap-4">
          <div>
            <div className="text-[12.5px] text-muted">Currently in use</div>
            <div className="mt-0.5 text-[16px] font-semibold text-primary">
              {activeSpeech.display_name}
            </div>
            <div className="text-[13px] text-secondary tabular-nums">
              {activeSpeech.status === 'installed' ? 'Installed' : 'Not downloaded'} ·{' '}
              {formatSizeMb(activeSpeech.disk_size_mb)}
            </div>
          </div>
          {activeSpeech.status !== 'installed' && (
            <Button variant="primary" size="sm" onClick={() => void handleDownload(activeSpeech)}>
              <Download className="h-3.5 w-3.5" />
              <span>Download</span>
            </Button>
          )}
        </section>
      )}

      {/* Speech Recognition */}
      <section className="space-y-2.5">
        <h2 className="text-[20px] font-semibold text-primary">Speech recognition</h2>
        <div className="divide-y divide-border rounded-[10px] border border-border bg-surface">
          {speechModels.map(renderModelRow)}
        </div>
      </section>

      {/* Speaker Recognition */}
      <section className="space-y-2.5">
        <h2 className="text-[20px] font-semibold text-primary">Speaker recognition</h2>
        <div className="divide-y divide-border rounded-[10px] border border-border bg-surface">
          {diarizationModels.map(renderModelRow)}
          <div className="px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-[13.5px] text-secondary">
              <KeyRound className="h-4 w-4 text-muted" />
              <span>
                {hasHfToken
                  ? 'Hugging Face access token saved'
                  : 'Optional Hugging Face token for speaker separation'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              {!hasHfToken ? (
                <>
                  <input
                    type="password"
                    value={hfTokenInput}
                    onChange={(e) => setHfTokenInput(e.target.value)}
                    placeholder="hf_..."
                    aria-label="Hugging Face token"
                    className="h-8 w-44 rounded-[7px] border border-border bg-canvas px-2.5 text-[13px] text-primary focus:border-accent focus:outline-none"
                  />
                  <Button variant="secondary" size="sm" onClick={() => void handleSaveHf()}>
                    Save
                  </Button>
                </>
              ) : (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    void api.clearHfToken().then(() => {
                      setHasHfToken(false);
                      playSound('delete');
                    });
                  }}
                >
                  Remove token
                </Button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Local Summaries */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-[20px] font-semibold text-primary">Local summaries</h2>
          <span className="text-[12.5px] text-muted">
            {ollamaRunning ? 'Ollama connected' : 'Requires Ollama'}
          </span>
        </div>
        <div className="divide-y divide-border rounded-[10px] border border-border bg-surface">
          {summaryModels.map(renderModelRow)}
        </div>
      </section>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Remove downloaded model?"
        description={
          deleteTarget
            ? `Remove ${deleteTarget.display_name} (${formatSizeMb(deleteTarget.disk_size_mb)}) from disk? You can download it again anytime.`
            : ''
        }
        confirmLabel="Remove"
        destructive
        onConfirm={() => {
          if (!deleteTarget) return;
          void api
            .deleteModel(deleteTarget.id)
            .then(() => {
              playSound('delete');
              addToast({ type: 'success', title: 'Model removed' });
              onRefresh();
            })
            .catch((err) => addToast({ type: 'error', title: String(err) }));
        }}
      />
    </div>
  );
}
