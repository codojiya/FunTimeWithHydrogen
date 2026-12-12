import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Calendar as CalendarIcon } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { PlatformChip, Chip } from '@/components/ui/Badge';
import { SideSheet } from '@/components/ui/Dialog';
import { api, isTauri } from '@/lib/tauri';
import { useAppStore } from '@/store/useAppStore';
import type { CalendarDaySummary, Job } from '@/types';

export function CalendarScreen({ jobs }: { jobs: Job[] }) {
  const today = new Date();
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth() + 1); // 1-12
  const [summary, setSummary] = useState<CalendarDaySummary[]>([]);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  const setActiveJobId = useAppStore((s) => s.setActiveJobId);
  const setScreen = useAppStore((s) => s.setScreen);

  useEffect(() => {
    if (isTauri()) {
      api.getCalendarSummary(year, month).then(setSummary).catch(() => {});
    }
  }, [year, month, jobs.length]);

  const firstDay = new Date(year, month - 1, 1).getDay();
  const daysInMonth = new Date(year, month, 0).getDate();
  const monthLabel = new Date(year, month - 1, 1).toLocaleString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  const prevMonth = () => {
    if (month === 1) {
      setYear((y) => y - 1);
      setMonth(12);
    } else {
      setMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (month === 12) {
      setYear((y) => y + 1);
      setMonth(1);
    } else {
      setMonth((m) => m + 1);
    }
  };

  // PageUp / PageDown keyboard navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'PageUp') {
        e.preventDefault();
        prevMonth();
      } else if (e.key === 'PageDown') {
        e.preventDefault();
        nextMonth();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const dayJobs = selectedDate
    ? jobs.filter((j) => j.created_at.startsWith(selectedDate))
    : [];

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <CalendarIcon className="w-6 h-6 text-accent" />
          <h1 className="text-[24px] font-bold text-primary">{monthLabel}</h1>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={prevMonth} aria-label="Previous month">
            <ChevronLeft className="w-4 h-4" />
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setYear(today.getFullYear());
              setMonth(today.getMonth() + 1);
            }}
          >
            Today
          </Button>
          <Button variant="secondary" size="sm" onClick={nextMonth} aria-label="Next month">
            <ChevronRight className="w-4 h-4" />
          </Button>
        </div>
      </header>

      <Card className="p-4">
        <div className="grid grid-cols-7 gap-2 mb-2 text-center text-[12px] font-semibold text-muted">
          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
            <div key={d} className="py-1">
              {d}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-2">
          {Array.from({ length: firstDay }).map((_, i) => (
            <div key={`empty-${i}`} className="h-24 rounded-xl bg-transparent" />
          ))}

          {Array.from({ length: daysInMonth }).map((_, idx) => {
            const dayNum = idx + 1;
            const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
            const stats = summary.find((s) => s.date === dateStr);
            const hasJobs = (stats?.youtube_count ?? 0) + (stats?.instagram_count ?? 0) > 0;

            return (
              <button
                key={dateStr}
                type="button"
                onClick={() => setSelectedDate(dateStr)}
                className={`h-24 rounded-xl border p-2.5 flex flex-col justify-between text-left transition-colors ${
                  hasJobs
                    ? 'bg-accent-soft/60 border-accent/40 hover:bg-accent-soft'
                    : 'bg-card border-border hover:bg-elevated/60'
                }`}
              >
                <span className="text-[13px] font-semibold text-primary">
                  {dayNum}
                </span>

                {hasJobs && stats && (
                  <div className="flex flex-wrap gap-1.5">
                    {stats.youtube_count > 0 && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-youtube/20 text-youtube text-[11px] font-semibold">
                        <span className="w-1.5 h-1.5 rounded-full bg-youtube" />
                        {stats.youtube_count}
                      </span>
                    )}
                    {stats.instagram_count > 0 && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-instagram/20 text-instagram text-[11px] font-semibold">
                        <span className="w-1.5 h-1.5 rounded-full bg-instagram" />
                        {stats.instagram_count}
                      </span>
                    )}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </Card>

      {/* Slide-in Day Panel */}
      <SideSheet
        open={selectedDate !== null}
        onOpenChange={(open) => !open && setSelectedDate(null)}
        title={selectedDate ? `Jobs on ${selectedDate}` : 'Jobs'}
      >
        {dayJobs.length === 0 ? (
          <p className="text-[13px] text-muted text-center py-8">
            No transcripts on this day.
          </p>
        ) : (
          <div className="space-y-3">
            {dayJobs.map((job) => (
              <Card
                key={job.id}
                interactive
                onClick={() => {
                  setActiveJobId(job.id);
                  setSelectedDate(null);
                  setScreen('job');
                }}
                className="p-3.5 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <PlatformChip
                    platform={job.platform === 'instagram' ? 'instagram' : 'youtube'}
                  />
                  <Chip>{job.language.toUpperCase()}</Chip>
                </div>
                <div className="text-[14px] font-semibold text-primary devanagari">
                  {job.title}
                </div>
              </Card>
            ))}
          </div>
        )}
      </SideSheet>
    </div>
  );
}
