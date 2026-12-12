import { useEffect, useState, type ReactNode } from 'react';
import {
  Calendar,
  ChevronDown,
  ChevronRight,
  Cpu,
  HelpCircle,
  Home,
  Library,
  Loader2,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Settings,
} from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { formatCleanTitle } from '@/lib/format';
import { playSound } from '@/lib/sound';
import { BrandMark, TranscriboWordmark } from './BrandMark';
import { MediaThumbnail } from './MediaThumbnail';
import type { Job, ScreenId } from '@/types';

interface NavItem {
  id: ScreenId;
  label: string;
  icon: typeof Home;
  badge?: string;
}

export function AppShell({
  jobs,
  children,
}: {
  jobs: Job[];
  children: ReactNode;
}) {
  const screen = useAppStore((s) => s.screen);
  const setScreen = useAppStore((s) => s.setScreen);
  const sidebarCollapsed = useAppStore((s) => s.sidebarCollapsed);
  const toggleSidebar = useAppStore((s) => s.toggleSidebar);
  const activeJobId = useAppStore((s) => s.activeJobId);
  const setActiveJobId = useAppStore((s) => s.setActiveJobId);
  const processingJobId = useAppStore((s) => s.processingJobId);
  const activeDownloadsCount = useAppStore((s) => s.activeDownloadsCount);

  const [recentOpen, setRecentOpen] = useState(true);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        toggleSidebar();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [toggleSidebar]);

  const workspaceItems: NavItem[] = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'library', label: 'Library', icon: Library },
    { id: 'calendar', label: 'Calendar', icon: Calendar },
  ];

  const preferenceItems: NavItem[] = [
    {
      id: 'models',
      label: 'Models',
      icon: Cpu,
      badge: activeDownloadsCount > 0 ? String(activeDownloadsCount) : undefined,
    },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const recentCompleted = jobs.filter((j) => j.status === 'done').slice(0, 5);

  const navigate = (next: ScreenId) => {
    if (next !== screen) playSound('nav');
    setScreen(next);
  };

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-canvas text-primary">
      <aside
        aria-label="Primary navigation"
        className={`flex flex-col shrink-0 border-r border-border bg-sidebar transition-[width] duration-200 ease-native select-none ${
          sidebarCollapsed ? 'w-[68px]' : 'w-[256px]'
        }`}
      >
        {/* Brand Header */}
        <div className="flex h-16 items-center justify-between px-4">
          {!sidebarCollapsed && (
            <button
              type="button"
              onClick={() => navigate('home')}
              className="flex items-center gap-2.5 rounded-[8px] px-1 py-1 text-left hover:opacity-90 transition-opacity"
            >
              <BrandMark size={26} />
              <TranscriboWordmark />
            </button>
          )}
          <button
            type="button"
            onClick={toggleSidebar}
            title={sidebarCollapsed ? 'Expand sidebar (Ctrl+B)' : 'Collapse sidebar (Ctrl+B)'}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className={`inline-flex h-8 w-8 items-center justify-center rounded-[7px] text-muted hover:bg-hover hover:text-primary transition-colors ${
              sidebarCollapsed ? 'mx-auto' : ''
            }`}
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="h-[18px] w-[18px]" />
            ) : (
              <PanelLeftClose className="h-[18px] w-[18px]" />
            )}
          </button>
        </div>

        {/* Intentional New Transcription Action */}
        <div className="px-3.5 pb-4">
          <button
            type="button"
            onClick={() => {
              playSound('activate');
              setScreen('home');
              setTimeout(() => {
                document.getElementById('home-link-input')?.focus();
              }, 60);
            }}
            title="New transcription"
            className={`flex h-10 items-center justify-center gap-2 rounded-[9px] bg-elevated border border-border text-primary text-[15px] font-medium hover:bg-hover active:scale-[0.98] transition-all duration-100 ${
              sidebarCollapsed ? 'w-10 mx-auto px-0' : 'w-full px-3.5'
            }`}
          >
            <Plus className="h-[17px] w-[17px] text-accent shrink-0" strokeWidth={2.2} />
            {!sidebarCollapsed && <span>New transcription</span>}
          </button>
        </div>

        {/* Navigation */}
        <nav className="flex-1 overflow-y-auto px-3 space-y-6">
          <div className="space-y-1">
            {workspaceItems.map((item) => {
              const Icon = item.icon;
              const active = screen === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(item.id)}
                  title={sidebarCollapsed ? item.label : undefined}
                  aria-current={active ? 'page' : undefined}
                  className={`flex h-10 w-full items-center gap-3 rounded-[8px] px-3 text-[15px] font-medium transition-colors duration-120 ${
                    active
                      ? 'bg-selected text-primary'
                      : 'text-secondary hover:bg-hover hover:text-primary'
                  } ${sidebarCollapsed ? 'justify-center px-0' : ''}`}
                >
                  <Icon
                    className={`h-[18px] w-[18px] shrink-0 ${active ? 'text-accent' : ''}`}
                    strokeWidth={1.9}
                  />
                  {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                </button>
              );
            })}

            {processingJobId && (
              <button
                type="button"
                onClick={() => navigate('processing')}
                title={sidebarCollapsed ? 'Transcribing now' : undefined}
                aria-current={screen === 'processing' ? 'page' : undefined}
                className={`flex h-10 w-full items-center gap-3 rounded-[8px] px-3 text-[15px] font-medium transition-colors duration-120 ${
                  screen === 'processing'
                    ? 'bg-accent-subtle text-accent'
                    : 'text-accent hover:bg-hover'
                } ${sidebarCollapsed ? 'justify-center px-0' : ''}`}
              >
                <Loader2 className="h-[18px] w-[18px] shrink-0 animate-spin" />
                {!sidebarCollapsed && <span className="truncate">In progress</span>}
              </button>
            )}
          </div>

          {!sidebarCollapsed && recentCompleted.length > 0 && (
            <div>
              <button
                type="button"
                onClick={() => setRecentOpen((v) => !v)}
                className="flex w-full items-center justify-between px-3 pb-1.5 text-[12.5px] font-medium text-muted hover:text-secondary transition-colors"
              >
                <span>Recent</span>
                {recentOpen ? (
                  <ChevronDown className="h-3.5 w-3.5" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5" />
                )}
              </button>
              {recentOpen && (
                <div className="space-y-0.5">
                  {recentCompleted.map((job) => {
                    const isSelected = screen === 'job' && activeJobId === job.id;
                    const title = formatCleanTitle(job);
                    return (
                      <button
                        key={job.id}
                        type="button"
                        onClick={() => {
                          playSound('nav');
                          setActiveJobId(job.id);
                          setScreen('job');
                        }}
                        title={title}
                        className={`flex h-9 w-full items-center gap-2.5 rounded-[8px] px-2.5 text-left text-[14px] transition-colors duration-100 ${
                          isSelected
                            ? 'bg-selected text-primary font-medium'
                            : 'text-secondary hover:bg-hover hover:text-primary'
                        }`}
                      >
                        <MediaThumbnail job={job} size="xs" />
                        <span className="truncate">{title}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          <div className="space-y-1">
            {preferenceItems.map((item) => {
              const Icon = item.icon;
              const active = screen === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(item.id)}
                  title={sidebarCollapsed ? item.label : undefined}
                  aria-current={active ? 'page' : undefined}
                  className={`flex h-10 w-full items-center gap-3 rounded-[8px] px-3 text-[15px] font-medium transition-colors duration-120 ${
                    active
                      ? 'bg-selected text-primary'
                      : 'text-secondary hover:bg-hover hover:text-primary'
                  } ${sidebarCollapsed ? 'justify-center px-0' : ''}`}
                >
                  <Icon
                    className={`h-[18px] w-[18px] shrink-0 ${active ? 'text-accent' : ''}`}
                    strokeWidth={1.9}
                  />
                  {!sidebarCollapsed && (
                    <span className="flex-1 truncate text-left">{item.label}</span>
                  )}
                  {!sidebarCollapsed && item.badge && (
                    <span className="rounded-full bg-accent-subtle px-2 py-0.5 text-[11.5px] font-semibold text-accent tabular-nums">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </nav>

        {/* Footer: Help */}
        <div className="border-t border-border p-3">
          <button
            type="button"
            onClick={() => navigate('help')}
            title={sidebarCollapsed ? 'Help & diagnostics' : undefined}
            aria-current={screen === 'help' ? 'page' : undefined}
            className={`flex h-10 w-full items-center gap-3 rounded-[8px] px-3 text-[15px] font-medium transition-colors duration-120 ${
              screen === 'help'
                ? 'bg-selected text-primary'
                : 'text-secondary hover:bg-hover hover:text-primary'
            } ${sidebarCollapsed ? 'justify-center px-0' : ''}`}
          >
            <HelpCircle
              className={`h-[18px] w-[18px] shrink-0 ${screen === 'help' ? 'text-accent' : ''}`}
              strokeWidth={1.9}
            />
            {!sidebarCollapsed && <span>Help</span>}
          </button>
        </div>
      </aside>

      <main className="flex-1 min-w-0 overflow-y-auto bg-canvas">
        <div key={screen} className="min-h-full animate-view-enter">
          {children}
        </div>
      </main>
    </div>
  );
}
