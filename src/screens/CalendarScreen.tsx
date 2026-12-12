import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, ExternalLink, RotateCcw, Trash2 } from 'lucide-react';
import { api } from '@/lib/tauri';
import {
  formatCleanTitle,
  formatDuration,
  formatFullHeadingDate,
  humanizeError,
  platformLabel,
} from '@/lib/format';
import { playSound } from '@/lib/sound';
import { useAppStore } from '@/store/useAppStore';
import { CharacterPortrait } from '@/components/illustrations/Characters';
import { Button } from '@/components/ui/Button';
import { DropdownMenu } from '@/components/ui/DropdownMenu';
import { MediaThumbnail } from '@/components/ui/MediaThumbnail';
import { PlatformIcon } from '@/components/ui/PlatformIcon';
import type { CalendarDaySummary, Job } from '@/types';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function toDateKey(year: number, monthIndex: number, day: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function CalendarScreen({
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

  const now = new Date();
  const [viewYear, setViewYear] = useState(now.getFullYear());
  const [viewMonth, setViewMonth] = useState(now.getMonth());
  const [selectedDay, setSelectedDay] = useState(now.getDate());
  const [summaries, setSummaries] = useState<CalendarDaySummary[]>([]);

  useEffect(() => {
    void api
      .getCalendarSummary(viewYear, viewMonth + 1)
      .then(setSummaries)
      .catch(() => setSummaries([]));
  }, [viewYear, viewMonth, jobs.length]);

  const summaryMap = useMemo(() => {
    const map = new Map<string, CalendarDaySummary>();
    for (const s of summaries) map.set(s.date, s);
    return map;
  }, [summaries]);

  const firstDayOffset = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

  const selectedDateKey = toDateKey(viewYear, viewMonth, selectedDay);
  const selectedJobs = useMemo(
    () =>
      jobs.filter((j) => {
        const d = new Date(j.created_at);
        if (Number.isNaN(d.getTime())) return false;
        return toDateKey(d.getFullYear(), d.getMonth(), d.getDate()) === selectedDateKey;
      }),
    [jobs, selectedDateKey]
  );

  const monthHeading = new Date(viewYear, viewMonth, 1).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
    setSelectedDay(1);
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
    setSelectedDay(1);
  };

  const goToday = () => {
    const t = new Date();
    setViewYear(t.getFullYear());
    setViewMonth(t.getMonth());
    setSelectedDay(t.getDate());
  };

  const cells: Array<number | null> = [
    ...Array.from({ length: firstDayOffset }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];
  while (cells.length % 7 !== 0) cells.push(null);

  const isToday = (day: number) =>
    viewYear === now.getFullYear() &&
    viewMonth === now.getMonth() &&
    day === now.getDate();

  return (
    <div className="mx-auto max-w-[1120px] px-8 py-9 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-[29px] font-semibold tracking-[-0.015em] text-primary">
          {monthHeading}
        </h1>
        <div className="flex items-center gap-1.5">
          <Button variant="secondary" size="sm" onClick={goToday}>
            Today
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={goPrevMonth}
            aria-label="Previous month"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={goNextMonth}
            aria-label="Next month"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* Coherent Grid + Integrated Side Agenda */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-6 items-start">
        {/* Month Grid */}
        <div className="overflow-hidden rounded-[10px] border border-border bg-surface">
          <div className="grid grid-cols-7 border-b border-border bg-sidebar/60">
            {WEEKDAYS.map((wd) => (
              <div
                key={wd}
                className="py-2.5 text-center text-[12.5px] font-medium text-muted"
              >
                {wd}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7">
            {cells.map((day, idx) => {
              if (day === null) {
                return (
                  <div
                    key={`empty-${idx}`}
                    className="h-[88px] border-b border-r border-border/60 bg-canvas/30 last:border-r-0"
                  />
                );
              }

              const key = toDateKey(viewYear, viewMonth, day);
              const summary = summaryMap.get(key);
              const total = (summary?.youtube_count ?? 0) + (summary?.instagram_count ?? 0);
              const selected = day === selectedDay;
              const today = isToday(day);

              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSelectedDay(day)}
                  className={`flex h-[88px] flex-col justify-between border-b border-r border-border/60 p-2.5 text-left transition-colors duration-100 ${
                    selected
                      ? 'bg-selected'
                      : 'hover:bg-hover'
                  }`}
                >
                  <span
                    className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-[13.5px] tabular-nums ${
                      today
                        ? 'bg-accent text-on-accent font-semibold'
                        : selected
                          ? 'font-semibold text-primary'
                          : 'text-primary'
                    }`}
                  >
                    {day}
                  </span>

                  {total > 0 && (
                    <div className="flex items-center justify-between gap-1">
                      <div className="flex items-center gap-1">
                        {(summary?.youtube_count ?? 0) > 0 && (
                          <PlatformIcon platform="youtube" size={12} />
                        )}
                        {(summary?.instagram_count ?? 0) > 0 && (
                          <PlatformIcon platform="instagram" size={12} />
                        )}
                      </div>
                      <span className="text-[12px] font-medium text-secondary tabular-nums">
                        {total}
                      </span>
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Integrated Day Agenda Panel */}
        <aside className="rounded-[10px] border border-border bg-surface p-5 space-y-4">
          <div>
            <h2 className="text-[18px] font-semibold text-primary">
              {formatFullHeadingDate(viewYear, viewMonth, selectedDay)}
            </h2>
            <p className="mt-0.5 text-[13.5px] text-secondary">
              {selectedJobs.length === 0
                ? 'No activity'
                : selectedJobs.length === 1
                  ? '1 transcription'
                  : `${selectedJobs.length} transcriptions`}
            </p>
          </div>

          {selectedJobs.length === 0 ? (
            <div className="flex flex-col items-center py-8 text-center">
              <CharacterPortrait variant={2} mood="idle" size={88} />
              <p className="mt-3 font-hand text-[24px] leading-snug text-primary">
                Quiet day
              </p>
              <p className="mt-1 text-[13.5px] text-secondary">
                No transcriptions recorded on this date.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-border">
              {selectedJobs.map((job) => {
                const title = formatCleanTitle(job);
                const duration = formatDuration(job.duration_seconds);
                const isFailed = job.status === 'failed' || job.status === 'cancelled';

                return (
                  <div
                    key={job.id}
                    onClick={() => {
                      if (!isFailed) {
                        setActiveJobId(job.id);
                        setScreen('job');
                      }
                    }}
                    className={`flex items-center gap-3 py-3 ${
                      !isFailed ? 'cursor-pointer hover:bg-hover/60 -mx-2 px-2 rounded-[8px]' : ''
                    } transition-colors`}
                  >
                    <MediaThumbnail job={job} size="sm" />
                    <div className="flex-1 min-w-0">
                      <div className="truncate text-[14px] font-medium text-primary">
                        {title}
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-[12.5px] text-secondary">
                        <span>{platformLabel(job.platform)}</span>
                        {isFailed ? (
                          <>
                            <span>·</span>
                            <span className="text-danger">Incomplete</span>
                          </>
                        ) : (
                          duration !== '—' && (
                            <>
                              <span>·</span>
                              <span className="tabular-nums">{duration}</span>
                            </>
                          )
                        )}
                      </div>
                    </div>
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
                            ]
                          : [
                              {
                                label: 'Retry',
                                icon: <RotateCcw className="h-3.5 w-3.5" />,
                                onClick: async () => {
                                  try {
                                    clearLiveSegments();
                                    const started = await api.startSingleLink(job.url);
                                    setProcessingJobId(started.id);
                                    playSound('start');
                                    setScreen('processing');
                                    onRefresh();
                                  } catch (err) {
                                    addToast({ type: 'error', title: humanizeError(String(err)) });
                                  }
                                },
                              },
                            ]),
                        {
                          label: 'Open original video',
                          icon: <ExternalLink className="h-3.5 w-3.5" />,
                          onClick: () => void api.openExternalUrl(job.url),
                        },
                        {
                          label: 'Delete',
                          icon: <Trash2 className="h-3.5 w-3.5" />,
                          destructive: true,
                          separatorBefore: true,
                          onClick: () => {
                            void api.deleteJobs([job.id], true).then(() => {
                              playSound('delete');
                              onRefresh();
                            });
                          },
                        },
                      ]}
                    />
                  </div>
                );
              })}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
