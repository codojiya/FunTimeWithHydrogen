import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  ExternalLink,
  FolderOpen,
  Pencil,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { api } from '@/lib/tauri';
import {
  extractHashtags,
  formatCleanTitle,
  formatDuration,
  formatLanguageLabel,
  formatReadableDate,
  formatSpeakerCount,
  formatTimestamp,
  platformLabel,
} from '@/lib/format';
import { playSound } from '@/lib/sound';
import { useAppStore } from '@/store/useAppStore';
import { SpeakerAvatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog, Dialog } from '@/components/ui/Dialog';
import { DropdownMenu } from '@/components/ui/DropdownMenu';
import { MediaThumbnail } from '@/components/ui/MediaThumbnail';
import { PlatformIcon } from '@/components/ui/PlatformIcon';
import type { JobDetail } from '@/types';

type WorkspaceTab = 'transcript' | 'summary' | 'speakers' | 'ai_ready';

export function JobViewScreen({ onRefresh }: { onRefresh: () => void }) {
  const activeJobId = useAppStore((s) => s.activeJobId);
  const setScreen = useAppStore((s) => s.setScreen);
  const transcriptTextSize = useAppStore((s) => s.transcriptTextSize);
  const addToast = useAppStore((s) => s.addToast);

  const [detail, setDetail] = useState<JobDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<WorkspaceTab>('transcript');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [copied, setCopied] = useState(false);
  const [editingSpeakerId, setEditingSpeakerId] = useState<string | null>(null);
  const [speakerNameInput, setSpeakerNameInput] = useState('');
  const [renameOpen, setRenameOpen] = useState(false);
  const [titleInput, setTitleInput] = useState('');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [generatingSummary, setGeneratingSummary] = useState(false);

  const loadDetail = useCallback(async () => {
    if (!activeJobId) return;
    setLoading(true);
    try {
      const data = await api.getJobDetail(activeJobId);
      setDetail(data);
    } catch (err) {
      addToast({ type: 'error', title: 'Could not open transcription', description: String(err) });
    } finally {
      setLoading(false);
    }
  }, [activeJobId, addToast]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const speakerIndexMap = useMemo(() => {
    const map = new Map<string, number>();
    if (!detail) return map;
    detail.speakers.forEach((sp, i) => {
      map.set(sp.id, i);
      map.set(sp.label, i);
    });
    return map;
  }, [detail]);

  const filteredSegments = useMemo(() => {
    if (!detail) return [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return detail.segments;
    return detail.segments.filter(
      (s) =>
        s.text.toLowerCase().includes(q) || s.speaker_label.toLowerCase().includes(q)
    );
  }, [detail, searchQuery]);

  if (loading || !detail) {
    return (
      <div className="mx-auto max-w-[820px] px-8 py-12 text-[14.5px] text-secondary">
        Loading transcription...
      </div>
    );
  }

  const { job, speakers, summary_md, ai_ready_txt } = detail;
  const cleanTitle = formatCleanTitle(job);
  const hashtags = extractHashtags(job.title).slice(0, 4);
  const duration = formatDuration(job.duration_seconds);
  const speakerStr = formatSpeakerCount(job.speaker_count);
  const dateStr = formatReadableDate(job.created_at);

  const bodySizeClass =
    transcriptTextSize === 'sm'
      ? 'text-[16px] leading-[1.68]'
      : transcriptTextSize === 'lg'
        ? 'text-[19px] leading-[1.76]'
        : 'text-[17.5px] leading-[1.74]';

  const handleCopyActive = async () => {
    const content =
      tab === 'summary'
        ? summary_md
        : tab === 'ai_ready'
          ? ai_ready_txt
          : detail.segments.map((s) => s.text).join('\n');
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      playSound('copy');
      setTimeout(() => setCopied(false), 1800);
    } catch {
      addToast({ type: 'error', title: 'Could not copy to clipboard' });
    }
  };

  const handleGenerateSummary = async () => {
    setGeneratingSummary(true);
    try {
      await api.retryJobSummary(job.id);
      playSound('complete');
      await loadDetail();
      setTab('summary');
    } catch (err) {
      playSound('error');
      addToast({ type: 'error', title: 'Summary unavailable', description: String(err) });
    } finally {
      setGeneratingSummary(false);
    }
  };

  const handleSaveSpeaker = async (speakerId: string) => {
    const trimmed = speakerNameInput.trim();
    if (!trimmed) {
      setEditingSpeakerId(null);
      return;
    }
    try {
      await api.renameSpeaker(job.id, speakerId, trimmed);
      setEditingSpeakerId(null);
      await loadDetail();
    } catch (err) {
      addToast({ type: 'error', title: String(err) });
    }
  };

  const renderHighlighted = (text: string) => {
    const q = searchQuery.trim();
    if (!q) return text;
    const parts = text.split(new RegExp(`(${q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi'));
    return parts.map((part, i) =>
      part.toLowerCase() === q.toLowerCase() ? (
        <mark key={i} className="rounded bg-accent-subtle px-0.5 text-accent">
          {part}
        </mark>
      ) : (
        part
      )
    );
  };

  return (
    <div className="mx-auto max-w-[920px] px-8 py-7 space-y-6">
      {/* Back */}
      <button
        type="button"
        onClick={() => setScreen('library')}
        className="inline-flex items-center gap-1.5 text-[13.5px] font-medium text-secondary hover:text-primary transition-colors"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>Library</span>
      </button>

      {/* Clean Editorial Header */}
      <header className="flex flex-wrap items-start gap-5">
        <MediaThumbnail job={job} size="lg" />
        <div className="flex-1 min-w-[260px] space-y-2">
          <div className="flex items-start justify-between gap-3">
            <h1 className="text-[28px] font-semibold tracking-[-0.015em] text-primary leading-snug">
              {cleanTitle}
            </h1>
            <div className="flex items-center gap-1.5 shrink-0">
              <Button variant="primary" size="sm" onClick={() => void handleCopyActive()}>
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setSearchOpen((v) => !v)}
                aria-label="Search transcript"
              >
                <Search className="h-3.5 w-3.5" />
              </Button>
              <DropdownMenu
                ariaLabel="Transcript actions"
                actions={[
                  {
                    label: 'Rename',
                    icon: <Pencil className="h-3.5 w-3.5" />,
                    onClick: () => {
                      setTitleInput(cleanTitle);
                      setRenameOpen(true);
                    },
                  },
                  {
                    label: 'Open original video',
                    icon: <ExternalLink className="h-3.5 w-3.5" />,
                    onClick: () => void api.openExternalUrl(job.url),
                  },
                  {
                    label: 'Open local folder',
                    icon: <FolderOpen className="h-3.5 w-3.5" />,
                    disabled: !job.folder_path,
                    onClick: () => void api.openJobFolder(job.folder_path),
                  },
                  {
                    label: 'Export AI-ready text',
                    icon: <Download className="h-3.5 w-3.5" />,
                    onClick: () => {
                      void navigator.clipboard.writeText(ai_ready_txt);
                      addToast({ type: 'success', title: 'Copied AI-ready format' });
                    },
                  },
                  {
                    label: 'Delete transcription',
                    icon: <Trash2 className="h-3.5 w-3.5" />,
                    destructive: true,
                    separatorBefore: true,
                    onClick: () => setDeleteOpen(true),
                  },
                ]}
              />
            </div>
          </div>

          {/* Metadata line */}
          <div className="flex flex-wrap items-center gap-2 text-[13.5px] text-secondary">
            <PlatformIcon platform={job.platform} size={14} />
            <span>{platformLabel(job.platform)}</span>
            {duration !== '—' && (
              <>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{duration}</span>
              </>
            )}
            {job.language && (
              <>
                <span aria-hidden="true">·</span>
                <span>{formatLanguageLabel(job.language)}</span>
              </>
            )}
            {speakerStr && (
              <>
                <span aria-hidden="true">·</span>
                <span>{speakerStr}</span>
              </>
            )}
            {dateStr && (
              <>
                <span aria-hidden="true">·</span>
                <span>{dateStr}</span>
              </>
            )}
          </div>

          {hashtags.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {hashtags.map((tag) => (
                <span key={tag} className="text-[12.5px] text-muted">
                  {tag}
                </span>
              ))}
            </div>
          )}
        </div>
      </header>

      {/* Workspace Tabs + Inline Search */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border">
        <div className="flex items-center gap-6" role="tablist">
          {(
            [
              ['transcript', 'Transcript'],
              ['summary', 'Summary'],
              ['speakers', 'Speakers'],
              ['ai_ready', 'AI Ready'],
            ] as const
          ).map(([id, label]) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(id)}
                className={`relative pb-3 text-[14.5px] font-medium transition-colors duration-100 ${
                  active ? 'text-primary' : 'text-muted hover:text-secondary'
                }`}
              >
                {label}
                {active && (
                  <span className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-accent" />
                )}
              </button>
            );
          })}
        </div>

        {searchOpen && tab === 'transcript' && (
          <div className="pb-2">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Find in transcript..."
              autoFocus
              className="h-8 w-56 rounded-[7px] border border-border bg-surface px-2.5 text-[13.5px] text-primary placeholder:text-muted focus:border-accent focus:outline-none"
            />
          </div>
        )}
      </div>

      {/* Transcript Document Surface */}
      {tab === 'transcript' && (
        <article className="max-w-[740px] space-y-5 pb-12">
          {filteredSegments.length === 0 ? (
            <p className="text-[15px] text-secondary py-6">
              {searchQuery ? 'No matching lines found.' : 'No spoken segments were detected.'}
            </p>
          ) : (
            filteredSegments.map((seg) => {
              const spIdx =
                (seg.speaker_id ? speakerIndexMap.get(seg.speaker_id) : undefined) ??
                speakerIndexMap.get(seg.speaker_label) ??
                0;
              return (
                <div key={seg.id} className="flex items-start gap-3.5">
                  <div className="pt-1">
                    <SpeakerAvatar label={seg.speaker_label || 'Speaker'} index={spIdx} size={32} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-baseline gap-2.5">
                      <span className="text-[13.5px] font-semibold text-primary">
                        {seg.speaker_label || 'Speaker'}
                      </span>
                      <span className="text-[12.5px] text-muted tabular-nums">
                        {formatTimestamp(seg.start_seconds)}
                      </span>
                    </div>
                    <p className={`mt-1 text-primary devanagari ${bodySizeClass}`}>
                      {renderHighlighted(seg.text)}
                    </p>
                  </div>
                </div>
              );
            })
          )}
        </article>
      )}

      {/* Summary */}
      {tab === 'summary' && (
        <section className="max-w-[740px] space-y-4 pb-12">
          {summary_md.trim() ? (
            <div className="space-y-3 whitespace-pre-wrap text-[15.5px] leading-[1.7] text-primary">
              {summary_md}
            </div>
          ) : (
            <div className="rounded-[10px] border border-border bg-surface p-6 space-y-3">
              <div className="text-[16px] font-semibold text-primary">No summary yet</div>
              <p className="text-[14px] text-secondary">
                Generate a local summary using your configured summary model.
              </p>
              <Button
                variant="primary"
                size="sm"
                disabled={generatingSummary}
                onClick={() => void handleGenerateSummary()}
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>{generatingSummary ? 'Generating...' : 'Generate summary'}</span>
              </Button>
            </div>
          )}
        </section>
      )}

      {/* Speakers */}
      {tab === 'speakers' && (
        <section className="max-w-[640px] divide-y divide-border rounded-[10px] border border-border bg-surface">
          {speakers.length === 0 ? (
            <div className="p-6 text-[14.5px] text-secondary">
              Speaker separation was not enabled for this transcription.
            </div>
          ) : (
            speakers.map((sp, idx) => (
              <div key={sp.id} className="flex items-center gap-3.5 px-4 py-3.5">
                <SpeakerAvatar label={sp.display_name || sp.label} index={idx} size={40} />
                <div className="flex-1 min-w-0">
                  {editingSpeakerId === sp.id ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void handleSaveSpeaker(sp.id);
                      }}
                      className="flex items-center gap-2"
                    >
                      <input
                        type="text"
                        value={speakerNameInput}
                        onChange={(e) => setSpeakerNameInput(e.target.value)}
                        autoFocus
                        className="h-8 rounded-[6px] border border-accent bg-canvas px-2.5 text-[14px] text-primary focus:outline-none"
                      />
                      <Button type="submit" variant="primary" size="sm">
                        Save
                      </Button>
                    </form>
                  ) : (
                    <>
                      <div className="text-[15px] font-medium text-primary">
                        {sp.display_name || sp.label}
                      </div>
                      <div className="text-[13px] text-secondary tabular-nums">
                        {sp.segment_count} segments · {formatDuration(sp.talk_seconds)}
                      </div>
                    </>
                  )}
                </div>
                {editingSpeakerId !== sp.id && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setEditingSpeakerId(sp.id);
                      setSpeakerNameInput(sp.display_name || sp.label);
                    }}
                  >
                    Rename
                  </Button>
                )}
              </div>
            ))
          )}
        </section>
      )}

      {/* AI Ready */}
      {tab === 'ai_ready' && (
        <section className="max-w-[740px] space-y-3 pb-12">
          <div className="flex items-center justify-between">
            <span className="text-[13.5px] text-secondary">
              Formatted for pasting into notes or language models
            </span>
            <Button variant="secondary" size="sm" onClick={() => void handleCopyActive()}>
              <Copy className="h-3.5 w-3.5" />
              <span>Copy AI Ready</span>
            </Button>
          </div>
          <pre className="whitespace-pre-wrap rounded-[10px] border border-border bg-surface p-5 text-[14px] leading-relaxed text-primary font-sans">
            {ai_ready_txt}
          </pre>
        </section>
      )}

      {/* Rename Job Dialog */}
      <Dialog open={renameOpen} onOpenChange={setRenameOpen} title="Rename transcription">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!titleInput.trim()) return;
            await api.renameJob(job.id, titleInput.trim());
            setRenameOpen(false);
            await loadDetail();
            onRefresh();
          }}
          className="space-y-4"
        >
          <input
            type="text"
            value={titleInput}
            onChange={(e) => setTitleInput(e.target.value)}
            autoFocus
            className="w-full rounded-[8px] border border-border bg-surface px-3 py-2 text-[14.5px] text-primary focus:border-accent focus:outline-none"
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setRenameOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={!titleInput.trim()}>
              Save
            </Button>
          </div>
        </form>
      </Dialog>

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Delete transcription?"
        description={`"${cleanTitle}" and its saved transcript files will be removed.`}
        confirmLabel="Delete"
        destructive
        onConfirm={() => {
          void api.deleteJobs([job.id], true).then(() => {
            playSound('delete');
            setScreen('library');
            onRefresh();
          });
        }}
      />
    </div>
  );
}
