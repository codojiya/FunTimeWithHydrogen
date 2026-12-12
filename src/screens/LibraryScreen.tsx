import { useMemo, useState } from 'react';
import {
  CheckSquare,
  Copy,
  Download,
  ExternalLink,
  FolderOpen,
  Pencil,
  RotateCcw,
  Search,
  Square,
  Trash2,
} from 'lucide-react';
import { save } from '@tauri-apps/plugin-dialog';
import { api, isTauri } from '@/lib/tauri';
import {
  formatCleanTitle,
  formatDuration,
  formatReadableDate,
  humanizeError,
  platformLabel,
} from '@/lib/format';
import { playSound } from '@/lib/sound';
import { useAppStore } from '@/store/useAppStore';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog, Dialog } from '@/components/ui/Dialog';
import { DropdownMenu } from '@/components/ui/DropdownMenu';
import { EmptyState } from '@/components/ui/EmptyState';
import { MediaThumbnail } from '@/components/ui/MediaThumbnail';
import { PlatformIcon } from '@/components/ui/PlatformIcon';
import type { Job } from '@/types';

export function LibraryScreen({
  jobs,
  onRefresh,
}: {
  jobs: Job[];
  onRefresh: () => void;
}) {
  const setScreen = useAppStore((s) => s.setScreen);
  const setActiveJobId = useAppStore((s) => s.setActiveJobId);
  const setProcessingJobId = useAppStore((s) => s.setProcessingJobId);
  const clearLiveSegments = useAppStore((s) => s.clearLiveSegments);
  const addToast = useAppStore((s) => s.addToast);

  const [search, setSearch] = useState('');
  const [platformFilter, setPlatformFilter] = useState<'all' | 'youtube' | 'instagram'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'done' | 'failed'>('all');
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'title'>('newest');

  const [selecting, setSelecting] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const [renameTarget, setRenameTarget] = useState<Job | null>(null);
  const [renameValue, setRenameValue] = useState('');

  const [deleteTargetIds, setDeleteTargetIds] = useState<string[] | null>(null);
  const [deleteFilesToo, setDeleteFilesToo] = useState(true);
  const [clearFailedOpen, setClearFailedOpen] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = jobs.filter((job) => {
      if (platformFilter !== 'all' && job.platform !== platformFilter) return false;
      if (statusFilter === 'done' && job.status !== 'done') return false;
      if (statusFilter === 'failed' && job.status !== 'failed' && job.status !== 'cancelled') {
        return false;
      }
      if (q) {
        const clean = formatCleanTitle(job).toLowerCase();
        const raw = (job.title || '').toLowerCase();
        if (!clean.includes(q) && !raw.includes(q) && !job.platform.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'oldest') return a.created_at.localeCompare(b.created_at);
      if (sortBy === 'title') return formatCleanTitle(a).localeCompare(formatCleanTitle(b));
      return b.created_at.localeCompare(a.created_at);
    });
  }, [jobs, search, platformFilter, statusFilter, sortBy]);

  const failedIds = useMemo(
    () => jobs.filter((j) => j.status === 'failed' || j.status === 'cancelled').map((j) => j.id),
    [jobs]
  );

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleCopyTranscript = async (job: Job) => {
    try {
      const detail = await api.getJobDetail(job.id);
      const text = detail.segments.map((s) => s.text).join('\n');
      await navigator.clipboard.writeText(text);
      playSound('activate');
      addToast({ type: 'success', title: 'Transcript copied' });
    } catch {
      addToast({ type: 'error', title: 'Could not copy transcript' });
    }
  };

  const handleExportTranscript = async (job: Job) => {
    try {
      const detail = await api.getJobDetail(job.id);
      const content = detail.segments.map((s) => s.text).join('\n\n');
      if (isTauri()) {
        const filePath = await save({
          defaultPath: `${formatCleanTitle(job).replace(/[<>:"/\\|?*]/g, '_')}.txt`,
          filters: [{ name: 'Text file', extensions: ['txt'] }],
        });
        if (filePath) {
          await navigator.clipboard.writeText(content);
          addToast({
            type: 'success',
            title: 'Transcript ready',
            description: 'Copied to clipboard. Saved files are also in the job folder.',
          });
        }
      } else {
        await navigator.clipboard.writeText(content);
        addToast({ type: 'success', title: 'Transcript copied' });
      }
    } catch {
      addToast({ type: 'error', title: 'Could not export transcript' });
    }
  };

  const handleRetry = async (job: Job) => {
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

  const confirmDelete = async () => {
    if (!deleteTargetIds || deleteTargetIds.length === 0) return;
    try {
      await api.deleteJobs(deleteTargetIds, deleteFilesToo);
      playSound('delete');
      addToast({
        type: 'success',
        title:
          deleteTargetIds.length === 1
            ? 'Transcription deleted'
            : `Deleted ${deleteTargetIds.length} transcriptions`,
      });
      setSelectedIds(new Set());
      setSelecting(false);
      setDeleteTargetIds(null);
      onRefresh();
    } catch (err) {
      addToast({ type: 'error', title: String(err) });
    }
  };

  const handleRenameSubmit = async () => {
    if (!renameTarget || !renameValue.trim()) return;
    try {
      await api.renameJob(renameTarget.id, renameValue.trim());
      playSound('activate');
      setRenameTarget(null);
      onRefresh();
    } catch (err) {
      addToast({ type: 'error', title: String(err) });
    }
  };

  return (
    <div className="mx-auto max-w-[960px] px-8 py-9 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-[29px] font-semibold tracking-[-0.015em] text-primary">Library</h1>
        <div className="flex items-center gap-2">
          {failedIds.length > 0 && (
            <Button variant="ghost" size="sm" onClick={() => setClearFailedOpen(true)}>
              Clear incomplete ({failedIds.length})
            </Button>
          )}
          <Button
            variant={selecting ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => {
              setSelecting((v) => !v);
              setSelectedIds(new Set());
            }}
          >
            {selecting ? 'Done' : 'Select'}
          </Button>
        </div>
      </div>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="flex flex-1 min-w-[220px] items-center gap-2 rounded-[8px] border border-border bg-surface px-3 h-9 focus-within:border-accent">
          <Search className="h-4 w-4 text-muted shrink-0" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search transcriptions"
            aria-label="Search transcriptions"
            className="w-full bg-transparent text-[14px] text-primary placeholder:text-muted focus:outline-none"
          />
        </div>

        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
          className="h-9 rounded-[8px] border border-border bg-surface px-3 text-[13.5px] text-primary focus:outline-none focus:border-accent"
        >
          <option value="all">All status</option>
          <option value="done">Completed</option>
          <option value="failed">Incomplete</option>
        </select>

        <select
          aria-label="Filter by platform"
          value={platformFilter}
          onChange={(e) => setPlatformFilter(e.target.value as typeof platformFilter)}
          className="h-9 rounded-[8px] border border-border bg-surface px-3 text-[13.5px] text-primary focus:outline-none focus:border-accent"
        >
          <option value="all">All sources</option>
          <option value="youtube">YouTube</option>
          <option value="instagram">Instagram</option>
        </select>

        <select
          aria-label="Sort transcriptions"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
          className="h-9 rounded-[8px] border border-border bg-surface px-3 text-[13.5px] text-primary focus:outline-none focus:border-accent"
        >
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
          <option value="title">Title A–Z</option>
        </select>
      </div>

      {/* Multi-select action bar */}
      {selecting && (
        <div className="flex items-center justify-between rounded-[8px] border border-border bg-elevated px-4 py-2.5">
          <span className="text-[13.5px] text-secondary">
            {selectedIds.size} selected
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setSelectedIds(new Set(filtered.map((j) => j.id)))}
            >
              Select all
            </Button>
            <Button
              variant="danger"
              size="sm"
              disabled={selectedIds.size === 0}
              onClick={() => {
                setDeleteFilesToo(true);
                setDeleteTargetIds(Array.from(selectedIds));
              }}
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Delete selected</span>
            </Button>
          </div>
        </div>
      )}

      {/* List */}
      {filtered.length === 0 ? (
        <div className="rounded-[10px] border border-border bg-surface">
          <EmptyState
            characterVariant={1}
            characterMood={search.trim() ? 'searching' : 'curious'}
            title={jobs.length === 0 ? 'Your library is quiet' : 'Nothing matched that search'}
            description={
              jobs.length === 0
                ? 'Completed transcriptions and saved media folders appear here.'
                : 'Try adjusting your search or filters.'
            }
          />
        </div>
      ) : (
        <div className="divide-y divide-border rounded-[10px] border border-border bg-surface">
          {filtered.map((job) => {
            const title = formatCleanTitle(job);
            const duration = formatDuration(job.duration_seconds);
            const date = formatReadableDate(job.created_at);
            const isFailed = job.status === 'failed' || job.status === 'cancelled';
            const isSelected = selectedIds.has(job.id);

            return (
              <div
                key={job.id}
                onClick={() => {
                  if (selecting) {
                    toggleSelect(job.id);
                  } else if (!isFailed) {
                    setActiveJobId(job.id);
                    setScreen('job');
                  }
                }}
                className={`flex cursor-pointer items-center gap-4 px-4 py-3 transition-colors duration-100 first:rounded-t-[10px] last:rounded-b-[10px] ${
                  isSelected ? 'bg-selected' : 'hover:bg-hover'
                }`}
              >
                {selecting && (
                  <button
                    type="button"
                    aria-label={`Select ${title}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleSelect(job.id);
                    }}
                    className="text-accent shrink-0"
                  >
                    {isSelected ? (
                      <CheckSquare className="h-4.5 w-4.5" />
                    ) : (
                      <Square className="h-4.5 w-4.5 text-muted" />
                    )}
                  </button>
                )}

                <MediaThumbnail job={job} size="md" />

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-[16.5px] font-medium text-primary">
                      {title}
                    </span>
                    {isFailed && (
                      <span className="shrink-0 rounded-[5px] bg-danger/15 px-1.5 py-0.5 text-[11.5px] font-medium text-danger">
                        Incomplete
                      </span>
                    )}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-[13px] text-secondary">
                    <PlatformIcon platform={job.platform} size={14} />
                    <span>{platformLabel(job.platform)}</span>
                    {isFailed ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-muted">{humanizeError(job.error_message)}</span>
                      </>
                    ) : (
                      <>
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
                      </>
                    )}
                  </div>
                </div>

                {!selecting && (
                  <DropdownMenu
                    ariaLabel={`Actions for ${title}`}
                    actions={[
                      ...(!isFailed
                        ? [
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
                              label: 'Export text',
                              icon: <Download className="h-3.5 w-3.5" />,
                              onClick: () => void handleExportTranscript(job),
                            },
                          ]
                        : [
                            {
                              label: 'Retry transcription',
                              icon: <RotateCcw className="h-3.5 w-3.5" />,
                              onClick: () => void handleRetry(job),
                            },
                          ]),
                      {
                        label: 'Rename',
                        icon: <Pencil className="h-3.5 w-3.5" />,
                        onClick: () => {
                          setRenameTarget(job);
                          setRenameValue(title);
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
                        label: 'Delete',
                        icon: <Trash2 className="h-3.5 w-3.5" />,
                        destructive: true,
                        separatorBefore: true,
                        onClick: () => {
                          setDeleteFilesToo(true);
                          setDeleteTargetIds([job.id]);
                        },
                      },
                    ]}
                  />
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Rename Dialog */}
      <Dialog
        open={Boolean(renameTarget)}
        onOpenChange={(open) => !open && setRenameTarget(null)}
        title="Rename transcription"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleRenameSubmit();
          }}
          className="space-y-4"
        >
          <input
            type="text"
            value={renameValue}
            onChange={(e) => setRenameValue(e.target.value)}
            autoFocus
            className="w-full rounded-[8px] border border-border bg-surface px-3 py-2 text-[14.5px] text-primary focus:border-accent focus:outline-none"
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setRenameTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={!renameValue.trim()}>
              Save
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Delete Confirmation with File vs History distinction */}
      <Dialog
        open={Boolean(deleteTargetIds)}
        onOpenChange={(open) => !open && setDeleteTargetIds(null)}
        title={
          deleteTargetIds && deleteTargetIds.length > 1
            ? `Delete ${deleteTargetIds.length} transcriptions?`
            : 'Delete transcription?'
        }
        description="Choose whether to remove only the history entry or also delete the saved local transcript folder."
      >
        <div className="space-y-4">
          <label className="flex items-start gap-2.5 text-[14px] text-primary cursor-pointer select-none">
            <input
              type="checkbox"
              checked={deleteFilesToo}
              onChange={(e) => setDeleteFilesToo(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded accent-[var(--accent)]"
            />
            <span>Also delete local transcript &amp; media files in the job folder</span>
          </label>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setDeleteTargetIds(null)}>
              Cancel
            </Button>
            <Button variant="danger" onClick={() => void confirmDelete()}>
              Delete
            </Button>
          </div>
        </div>
      </Dialog>

      <ConfirmDialog
        open={clearFailedOpen}
        onOpenChange={setClearFailedOpen}
        title="Clear incomplete items?"
        description={`Remove all ${failedIds.length} incomplete or stopped entries from your history? Completed transcriptions are untouched.`}
        confirmLabel="Clear incomplete"
        destructive
        onConfirm={() => {
          void api.deleteJobs(failedIds, true).then(() => {
            playSound('delete');
            onRefresh();
          });
        }}
      />
    </div>
  );
}
