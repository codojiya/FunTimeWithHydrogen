import React from 'react';
import {
  Home,
  Library,
  CalendarDays,
  Cpu,
  Settings,
  HelpCircle,
  Sun,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Download,
  Activity,
} from 'lucide-react';
import * as Tooltip from '@radix-ui/react-tooltip';
import { useAppStore } from '@/store/useAppStore';
import type { AppSettings, HardwareInfo, Job, ScreenId } from '@/types';

const NAV_ITEMS: { id: ScreenId; label: string; icon: React.ReactNode }[] = [
  { id: 'home', label: 'Transcribe', icon: <Home className="w-4 h-4 stroke-[1.75]" /> },
  { id: 'library', label: 'Library', icon: <Library className="w-4 h-4 stroke-[1.75]" /> },
  { id: 'calendar', label: 'Calendar', icon: <CalendarDays className="w-4 h-4 stroke-[1.75]" /> },
  { id: 'models', label: 'Models', icon: <Cpu className="w-4 h-4 stroke-[1.75]" /> },
  { id: 'settings', label: 'Settings', icon: <Settings className="w-4 h-4 stroke-[1.75]" /> },
];

export function AppShell({
  hardware,
  settings,
  recentJobs,
  onToggleTheme,
  children,
}: {
  hardware: HardwareInfo | null;
  settings: AppSettings | null;
  recentJobs: Job[];
  onToggleTheme: () => void;
  children: React.ReactNode;
}) {
  const screen = useAppStore((s) => s.screen);
  const setScreen = useAppStore((s) => s.setScreen);
  const theme = useAppStore((s) => s.theme);
  const sidebarCollapsed = useAppStore((s) => s.sidebarCollapsed);
  const toggleSidebar = useAppStore((s) => s.toggleSidebar);
  const activeDownloadsCount = useAppStore((s) => s.activeDownloadsCount);
  const processingJobId = useAppStore((s) => s.processingJobId);
  const setActiveJobId = useAppStore((s) => s.setActiveJobId);

  return (
    <Tooltip.Provider delayDuration={250}>
      <div className="flex h-screen w-screen overflow-hidden bg-canvas text-primary">
        {/* Single Unified Sidebar (228px expanded, 52px collapsed) */}
        <aside
          aria-label="Application navigation"
          className={`flex flex-col bg-sidebar border-r border-border transition-[width] duration-200 ease-native shrink-0 select-none ${
            sidebarCollapsed ? 'w-[52px]' : 'w-[228px]'
          }`}
        >
          {/* Header */}
          <div className="h-11 px-3 border-b border-border flex items-center justify-between gap-2">
            {!sidebarCollapsed && (
              <span className="text-[13px] font-semibold text-primary truncate">
                Video Transcriber
              </span>
            )}
            <button
              type="button"
              onClick={toggleSidebar}
              aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="text-muted hover:text-primary hover:bg-hover p-1.5 rounded-md transition-colors"
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen className="w-4 h-4 stroke-[1.75]" />
              ) : (
                <PanelLeftClose className="w-4 h-4 stroke-[1.75]" />
              )}
            </button>
          </div>

          {/* Primary Navigation */}
          <nav className="p-2 space-y-0.5">
            {NAV_ITEMS.map((item) => {
              const isActive =
                screen === item.id ||
                (item.id === 'home' && screen === 'processing') ||
                (item.id === 'library' && screen === 'job');

              const btn = (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setScreen(item.id)}
                  aria-label={item.label}
                  aria-current={isActive ? 'page' : undefined}
                  className={`w-full h-[34px] px-2.5 rounded-md flex items-center gap-2.5 text-[13px] font-medium transition-colors duration-100 ease-native ${
                    isActive
                      ? 'bg-selected text-primary'
                      : 'text-secondary hover:text-primary hover:bg-hover'
                  } ${sidebarCollapsed ? 'justify-center px-0' : ''}`}
                >
                  <span className={isActive ? 'text-accent' : 'text-secondary'}>
                    {item.icon}
                  </span>
                  {!sidebarCollapsed && <span className="truncate flex-1 text-left">{item.label}</span>}
                  {!sidebarCollapsed && item.id === 'models' && activeDownloadsCount > 0 && (
                    <span className="inline-flex items-center gap-1 text-[11px] text-accent tabular-nums">
                      <Download className="w-3 h-3" />
                      {activeDownloadsCount}
                    </span>
                  )}
                </button>
              );

              if (!sidebarCollapsed) return btn;
              return (
                <Tooltip.Root key={item.id}>
                  <Tooltip.Trigger asChild>{btn}</Tooltip.Trigger>
                  <Tooltip.Portal>
                    <Tooltip.Content
                      side="right"
                      sideOffset={8}
                      className="z-50 rounded-md bg-elevated border border-border px-2.5 py-1 text-[12px] font-medium text-primary shadow-md"
                    >
                      {item.label}
                    </Tooltip.Content>
                  </Tooltip.Portal>
                </Tooltip.Root>
              );
            })}

            {processingJobId && recentJobs.some((j) => j.id === processingJobId && j.status === 'running') && (
              <button
                type="button"
                onClick={() => setScreen('processing')}
                aria-label="Active job"
                className={`w-full h-[34px] px-2.5 rounded-md flex items-center gap-2.5 text-[13px] font-medium transition-colors ${
                  screen === 'processing'
                    ? 'bg-accent-subtle text-accent'
                    : 'text-accent hover:bg-hover'
                } ${sidebarCollapsed ? 'justify-center px-0' : ''}`}
              >
                <Activity className="w-4 h-4 animate-pulse shrink-0" />
                {!sidebarCollapsed && <span className="truncate">Active job</span>}
              </button>
            )}
          </nav>

          {/* Recent Transcripts */}
          {!sidebarCollapsed && (
            <div className="flex-1 overflow-y-auto px-2 pt-3 pb-2 border-t border-border mt-1">
              <div className="px-2.5 mb-1.5 text-[11px] font-medium text-muted">
                Recent
              </div>
              {recentJobs.length === 0 ? (
                <p className="px-2.5 py-2 text-[12px] text-muted">No transcripts yet</p>
              ) : (
                <div className="space-y-0.5">
                  {recentJobs.slice(0, 12).map((job) => (
                    <button
                      key={job.id}
                      type="button"
                      onClick={() => {
                        setActiveJobId(job.id);
                        setScreen('job');
                      }}
                      className="w-full h-8 px-2.5 rounded-md text-left text-[12.5px] text-secondary hover:text-primary hover:bg-hover truncate flex items-center gap-2 transition-colors"
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                          job.status === 'failed'
                            ? 'bg-danger'
                            : job.platform === 'youtube'
                            ? 'bg-youtube'
                            : 'bg-instagram'
                        }`}
                      />
                      <span className="truncate devanagari">
                        {job.title || job.canonical_id}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {sidebarCollapsed && <div className="flex-1" />}

          {/* Footer: Help, Theme, Hardware Status */}
          <div className="border-t border-border p-2 space-y-1">
            <div className={`flex items-center ${sidebarCollapsed ? 'flex-col gap-1' : 'justify-between px-1'}`}>
              <button
                type="button"
                onClick={() => setScreen('help')}
                aria-label="Help and Logs"
                className={`h-8 px-2 rounded-md flex items-center gap-2 text-[12px] transition-colors ${
                  screen === 'help'
                    ? 'bg-selected text-primary'
                    : 'text-secondary hover:text-primary hover:bg-hover'
                }`}
              >
                <HelpCircle className="w-4 h-4 stroke-[1.75]" />
                {!sidebarCollapsed && <span>Help &amp; logs</span>}
              </button>

              <button
                type="button"
                onClick={onToggleTheme}
                aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
                className="h-8 w-8 rounded-md text-secondary hover:text-primary hover:bg-hover flex items-center justify-center transition-colors"
              >
                {theme === 'dark' ? (
                  <Sun className="w-4 h-4 stroke-[1.75]" />
                ) : (
                  <Moon className="w-4 h-4 stroke-[1.75]" />
                )}
              </button>
            </div>

            {!sidebarCollapsed && (
              <div className="px-2 py-1.5 rounded-md bg-surface border border-border">
                <div className="text-[11px] font-medium text-primary truncate">
                  {hardware?.gpu_name ?? 'CPU Mode'}
                </div>
                <div className="text-[11px] text-muted truncate tabular-nums">
                  {settings?.speech_model ?? 'whisper-small'}
                </div>
              </div>
            )}
          </div>
        </aside>

        {/* Main Workspace */}
        <main className="flex-1 min-w-0 h-full overflow-y-auto bg-canvas">
          {children}
        </main>
      </div>
    </Tooltip.Provider>
  );
}
