import React, { useEffect, useState } from 'react';
import {
  ClipboardPaste,
  Layers,
  Play,
  Trash2,
  ArrowUpToLine,
  X,
  Clock,
  AlertTriangle,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { PlatformChip, Chip } from '@/components/ui/Badge';
import { AvatarStack } from '@/components/ui/Avatar';
import { EmptyState } from '@/components/ui/EmptyState';
import { SideSheet } from '@/components/ui/Dialog';
import { api, isTauri } from '@/lib/tauri';
import { useAppStore } from '@/store/useAppStore';
import type { Job, ParsedLink, StackItem } from '@/types';

export function HomeScreen({
  recentJobs,
  stackItems,
  onRefresh,
}: {
  recentJobs: Job[];
  stackItems: StackItem[];
  onRefresh: () => void;
}) {
  const [input, setInput] = useState('');
  const [previewLink, setPreviewLink] = useState<ParsedLink | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const stackOpen = useAppStore((s) => s.stackOpen);
  const setStackOpen = useAppStore((s) => s.setStackOpen);
  const setScreen = useAppStore((s) => s.setScreen);
  const setActiveJobId = useAppStore((s) => s.setActiveJobId);
  const setProcessingJobId = useAppStore((s) => s.setProcessingJobId);
  const clearLiveSegments = useAppStore((s) => s.clearLiveSegments);
  const addToast = useAppStore((s) => s.addToast);

  useEffect(() => {
    if (stackItems.length >= 2) {
      setStackOpen(true);
    }
  }, [stackItems.length, setStackOpen]);

  useEffect(() => {
    const trimmed = input.trim();
    if (!trimmed) {
      setPreviewLink(null);
      return;
    }
    if (!isTauri()) return;
    const timer = setTimeout(() => {
      api.parseLinksFromText(trimmed).then((list) => {
        setPreviewLink(list.length === 1 ? list[0] : null);
      });
    }, 150);
    return () => clearTimeout(timer);
  }, [input]);

  const handleSubmitText = async (rawText: string, source: StackItem['source'] = 'paste') => {
    const trimmed = rawText.trim();
    if (!trimmed) return;
    setSubmitting(true);
    try {
      if (!isTauri()) {
        addToast({ type: 'info', title: 'Preview mode', description: 'Run via Tauri to process links.' });
        return;
      }

      const parsed = await api.parseLinksFromText(trimmed);
      if (parsed.length === 1 && parsed[0].valid && stackItems.length === 0) {
        clearLiveSegments();
        const job = await api.startSingleLink(parsed[0].normalized ?? trimmed);
        setProcessingJobId(job.id);
        setInput('');
        setScreen('processing');
        onRefresh();
      } else {
        const res = await api.addLinksToStack(trimmed, source);
        setInput('');
        setStackOpen(true);
        onRefresh();

        if (res.duplicates.length > 0) {
          addToast({
            type: 'info',
            title: 'Already in stack',
            description: `${res.duplicates.length} duplicate link(s) merged.`,
          });
        }
        if (res.added.length > 0) {
          addToast({
            type: 'success',
            title: `Added to stack (${res.added.length})`,
          });
        }
        if (res.invalid.length > 0) {
          addToast({
            type: 'error',
            title: `${res.invalid.length} unsupported link(s)`,
            description: 'Review or remove invalid links in the stack.',
          });
        }
      }
    } catch (e) {
      addToast({ type: 'error', title: 'Link error', description: String(e) });
    } finally {
      setSubmitting(false);
    }
  };

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const activeTag = document.activeElement?.tagName.toLowerCase();
      if (activeTag === 'input' || activeTag === 'textarea') return;
      const text = e.clipboardData?.getData('text');
      if (text) {
        e.preventDefault();
        handleSubmitText(text, 'paste');
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  });

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    const text = e.dataTransfer.getData('text/plain');
    if (text) {
      await handleSubmitText(text, 'drop');
      return;
    }
    const file = e.dataTransfer.files[0];
    if (file && file.type.startsWith('text')) {
      const content = await file.text();
      await handleSubmitText(content, 'drop');
    }
  };

  const handleProcessAll = async () => {
    try {
      clearLiveSegments();
      const jobs = await api.processAllStack();
      if (jobs.length > 0) {
        setProcessingJobId(jobs[0].id);
        setStackOpen(false);
        setScreen('processing');
        onRefresh();
      }
    } catch (e) {
      addToast({ type: 'error', title: 'Could not start queue', description: String(e) });
    }
  };

  return (
    <div
      className="p-6 max-w-5xl mx-auto space-y-8"
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleDrop}
    >
      {/* Task-Focused Input Workspace (No decorative hero/gradients) */}
      <section className="space-y-3 pt-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-[24px] font-semibold text-primary tracking-tight">
              Transcribe
            </h1>
            <p className="text-[13px] text-secondary mt-0.5">
              Paste a YouTube or Instagram link, or press Ctrl+V anywhere. Multiple links open the Link Stack.
            </p>
          </div>
          {stackItems.length > 0 && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setStackOpen(true)}
            >
              <Layers className="w-4 h-4" />
              Link stack ({stackItems.length})
            </Button>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSubmitText(input, 'paste');
          }}
          className="flex items-center gap-2 bg-surface border border-border-strong rounded-lg px-3 h-11 focus-within:border-accent transition-colors"
        >
          <ClipboardPaste className="w-4 h-4 text-muted shrink-0" />
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="https://youtube.com/watch?v=... or https://instagram.com/reel/..."
            aria-label="Paste a YouTube or Instagram link"
            className="flex-1 bg-transparent border-0 text-[13.5px] text-primary placeholder:text-muted focus:outline-none"
          />
          {input && (
            <button
              type="button"
              onClick={() => setInput('')}
              aria-label="Clear link input"
              className="p-1 rounded text-muted hover:text-primary"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          {previewLink?.valid && previewLink.platform && (
            <PlatformChip platform={previewLink.platform} />
          )}
          <Button type="submit" loading={submitting} size="md">
            Transcribe
          </Button>
        </form>
      </section>

      {/* Flat List of Recent Jobs */}
      <section className="space-y-3">
        <div className="flex items-center justify-between border-b border-border pb-2">
          <h2 className="text-[15px] font-semibold text-primary">Recent</h2>
          {recentJobs.length > 0 && (
            <Button variant="ghost" size="sm" onClick={() => setScreen('library')}>
              Open library
            </Button>
          )}
        </div>

        {recentJobs.length === 0 ? (
          <EmptyState
            icon={<ClipboardPaste className="w-5 h-5" />}
            title="No transcripts yet"
            body="Paste a YouTube or Instagram link above to create your first local transcript."
          />
        ) : (
          <div className="divide-y divide-border border border-border rounded-lg bg-surface overflow-hidden">
            {recentJobs.slice(0, 8).map((job) => (
              <button
                key={job.id}
                type="button"
                onClick={() => {
                  setActiveJobId(job.id);
                  setScreen('job');
                }}
                className="w-full px-4 py-3 flex items-center justify-between gap-4 text-left hover:bg-hover transition-colors"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="text-[14px] font-medium text-primary truncate devanagari">
                    {job.title}
                  </div>
                  <div className="flex items-center gap-3 text-[12px] text-muted">
                    <PlatformChip
                      platform={job.platform === 'instagram' ? 'instagram' : 'youtube'}
                    />
                    <span className="tabular-nums">
                      {new Date(job.created_at).toLocaleDateString()}
                    </span>
                    {job.status === 'failed' && job.error_message && (
                      <span className="text-danger truncate max-w-xs">
                        {job.error_message}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-4 shrink-0">
                  <AvatarStack
                    names={Array.from({ length: Math.max(1, job.speaker_count) }, (_, i) =>
                      String.fromCharCode(65 + i)
                    )}
                  />
                  <span className="inline-flex items-center gap-1 text-[12px] text-secondary tabular-nums w-14 justify-end">
                    <Clock className="w-3.5 h-3.5 text-muted" />
                    {Math.round(job.duration_seconds / 60)}m
                  </span>
                  <Chip
                    tone={
                      job.status === 'done'
                        ? 'success'
                        : job.status === 'failed'
                        ? 'danger'
                        : 'warning'
                    }
                  >
                    {job.status}
                  </Chip>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Right-Side Link Stack Drawer */}
      <SideSheet
        open={stackOpen}
        onOpenChange={setStackOpen}
        title={`Link Stack (${stackItems.length})`}
        footer={
          <div className="flex items-center justify-between gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={async () => {
                await api.clearStack();
                onRefresh();
                setStackOpen(false);
              }}
            >
              <Trash2 className="w-4 h-4" />
              Clear
            </Button>
            <Button
              size="md"
              disabled={stackItems.filter((i) => i.status !== 'invalid').length === 0}
              onClick={handleProcessAll}
            >
              <Play className="w-4 h-4" />
              Process all ({stackItems.filter((i) => i.status !== 'invalid').length})
            </Button>
          </div>
        }
      >
        {stackItems.length === 0 ? (
          <p className="text-[13px] text-muted text-center py-8">
            Link Stack is empty. Paste multiple links to queue them here.
          </p>
        ) : (
          <div className="space-y-2">
            {stackItems.map((item) => (
              <div
                key={item.id}
                className="p-3 rounded-lg bg-canvas border border-border space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  {item.status === 'invalid' ? (
                    <Chip tone="danger">
                      <AlertTriangle className="w-3 h-3" />
                      Invalid
                    </Chip>
                  ) : (
                    <PlatformChip
                      platform={item.platform === 'instagram' ? 'instagram' : 'youtube'}
                    />
                  )}
                  <div className="flex items-center gap-1">
                    {item.status !== 'invalid' && (
                      <button
                        type="button"
                        title="Move to front"
                        aria-label="Move to front"
                        onClick={async () => {
                          await api.moveStackItemToFront(item.id);
                          onRefresh();
                        }}
                        className="p-1 rounded text-muted hover:text-primary hover:bg-hover"
                      >
                        <ArrowUpToLine className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      title="Remove from stack"
                      aria-label="Remove from stack"
                      onClick={async () => {
                        await api.removeStackItem(item.id);
                        onRefresh();
                      }}
                      className="p-1 rounded text-muted hover:text-danger hover:bg-hover"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="text-[13px] font-medium text-primary truncate font-mono">
                  {item.title || item.canonical_id || item.url}
                </div>

                {item.error_message && (
                  <p className="text-[12px] text-danger">{item.error_message}</p>
                )}
                {item.status === 'duplicate' && (
                  <p className="text-[12px] text-warning">
                    Already in Library. Will process again if kept.
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </SideSheet>
    </div>
  );
}
