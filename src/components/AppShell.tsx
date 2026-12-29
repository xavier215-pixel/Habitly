import React, { useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  Bell,
  BookOpen,
  Calendar,
  CheckCircle2,
  Download,
  Dumbbell,
  Gift,
  HeartPulse,
  Layers,
  LayoutGrid,
  Menu,
  Moon,
  Sparkles,
  Sun,
  Upload,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { NavTab } from '../types';
import { PWAInstallButton } from './PWAInstallButton';

interface AppShellProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  pointsBalance: number;
  resolvedDark: boolean;
  onToggleTheme: () => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
  googleConnected: boolean;
  toast: { title: string; body: string } | null;
  onDismissToast: () => void;
  children: React.ReactNode;
}

const NAV_ITEMS: { id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'today', label: 'Today', icon: CheckCircle2 },
  { id: 'assistant', label: 'AI Coach', icon: Sparkles },
  { id: 'calendar', label: 'Calendar', icon: Calendar },
  { id: 'study', label: 'Study', icon: BookOpen },
  { id: 'health', label: 'Health', icon: HeartPulse },
  { id: 'routines', label: 'Routines', icon: Layers },
  { id: 'workouts', label: 'Workouts', icon: Dumbbell },
  { id: 'meals', label: 'Meals', icon: UtensilsCrossed },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'rewards', label: 'Rewards', icon: Gift },
  { id: 'reminders', label: 'Reminders', icon: Bell },
];

const TAB_TITLES: Record<NavTab, string> = {
  today: 'Today',
  assistant: 'AI Coach',
  calendar: 'Calendar',
  study: 'Study hub',
  routines: 'Routines',
  workouts: 'Workouts',
  meals: 'Meal planner',
  health: 'Daily health',
  analytics: 'Streak analytics',
  rewards: 'Rewards',
  reminders: 'Reminders',
};

export const AppShell: React.FC<AppShellProps> = ({
  activeTab,
  onSelectTab,
  pointsBalance,
  resolvedDark,
  onToggleTheme,
  onExportBackup,
  onImportBackup,
  toast,
  onDismissToast,
  children,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const backupInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const handleBackupSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    onImportBackup(file);
    e.target.value = '';
  };

  const mobileTabs: NavTab[] = ['today', 'calendar', 'study', 'health'];

  return (
    <div className="min-h-screen bg-transparent text-[#141916] dark:text-[#F4F5FF] flex">
      <input
        ref={backupInputRef}
        type="file"
        accept="application/json,.json"
        onChange={handleBackupSelect}
        className="hidden"
      />

      {/* Desktop Floating Glass Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-60 lg:fixed lg:top-4 lg:bottom-4 lg:left-4 glass-panel rounded-3xl px-3.5 py-6 z-30">
        <div className="px-3 mb-7 flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#9B6CFF] to-[#42D9FF] text-[#090B14] font-display font-bold text-sm flex items-center justify-center shadow-[0_6px_18px_rgba(155,108,255,0.45)]">
            H
          </span>
          <span className="font-display text-xl font-bold tracking-tight text-[#141916] dark:text-[#F4F5FF] whitespace-nowrap">
            Habitly
          </span>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`w-full min-h-[42px] px-3 py-2 rounded-xl flex items-center gap-3 text-sm font-medium transition-all whitespace-nowrap ${
                  active
                    ? 'bg-[#9B6CFF]/18 dark:bg-[#9B6CFF]/20 border border-[#9B6CFF]/35 text-[#6D28D9] dark:text-[#F4F5FF] shadow-[0_4px_16px_rgba(155,108,255,0.2)]'
                    : 'border border-transparent text-[#5A625D] dark:text-[#9EA7C7] hover:bg-white/50 dark:hover:bg-white/[0.06] hover:text-[#141916] dark:hover:text-[#F4F5FF]'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#9B6CFF]' : ''}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="pt-4 mt-4 border-t border-black/[0.07] dark:border-white/[0.08] space-y-1.5">
          <PWAInstallButton />

          <button
            type="button"
            onClick={onToggleTheme}
            className="w-full min-h-[40px] px-3 py-2 rounded-xl flex items-center gap-3 text-sm text-[#5A625D] dark:text-[#9EA7C7] hover:bg-white/50 dark:hover:bg-white/[0.06] hover:text-[#141916] dark:hover:text-[#F4F5FF] transition-colors whitespace-nowrap"
          >
            {resolvedDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            <span>{resolvedDark ? 'Light mode' : 'Dark mode'}</span>
          </button>

          <button
            type="button"
            onClick={onExportBackup}
            className="w-full min-h-[38px] px-3 py-2 rounded-xl flex items-center gap-3 text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] hover:bg-white/50 dark:hover:bg-white/[0.06] hover:text-[#141916] dark:hover:text-[#F4F5FF] transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export backup</span>
          </button>

          <button
            type="button"
            onClick={() => backupInputRef.current?.click()}
            className="w-full min-h-[38px] px-3 py-2 rounded-xl flex items-center gap-3 text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] hover:bg-white/50 dark:hover:bg-white/[0.06] hover:text-[#141916] dark:hover:text-[#F4F5FF] transition-colors whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Restore backup</span>
          </button>

          <p className="px-3 pt-2 text-[11px] text-[#6B746E] dark:text-[#6D7799]">
            Saved locally on this device
          </p>
        </div>
      </aside>

      {/* Main content area */}
      <div className="flex-1 lg:pl-[268px] flex flex-col min-w-0">
        {/* Floating sticky top glass bar */}
        <header className="sticky top-3 z-30 mx-3 sm:mx-6 lg:mx-8 mt-3 h-[56px] glass-dock rounded-2xl px-4 sm:px-5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="lg:hidden font-display text-base font-bold tracking-tight whitespace-nowrap">
              Habitly
            </span>
            <h1 className="hidden lg:block font-display text-lg font-semibold text-[#141916] dark:text-[#F4F5FF] truncate">
              {TAB_TITLES[activeTab]}
            </h1>
            <span className="lg:hidden text-xs text-[#5A625D] dark:text-[#9EA7C7] truncate">
              / {TAB_TITLES[activeTab]}
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onSelectTab('rewards')}
              className="font-mono text-xs font-medium tabular-nums text-[#1F5E45] dark:text-[#9B6CFF] hover:underline whitespace-nowrap"
            >
              {pointsBalance.toLocaleString()} pts
            </button>
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={resolvedDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="lg:hidden min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-[#5A625D] dark:text-[#9EA7C7]"
            >
              {resolvedDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="lg:hidden min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-[#5A625D] dark:text-[#9EA7C7]"
            >
              <Menu className="w-5 h-5" />
            </button>
          </div>
        </header>

        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-28 lg:pb-12">
          {children}
        </main>
      </div>

      {/* Floating Glass Mobile Bottom Dock */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-3 left-3 right-3 z-40 h-[64px] glass-dock rounded-2xl px-1 grid grid-cols-5 items-center"
      >
        {mobileTabs.map((tabId) => {
          const item = NAV_ITEMS.find((i) => i.id === tabId)!;
          const Icon = item.icon;
          const active = activeTab === tabId;
          return (
            <button
              key={tabId}
              type="button"
              onClick={() => onSelectTab(tabId)}
              className={`min-h-[46px] mx-0.5 rounded-xl flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-all ${
                active
                  ? 'bg-[#9B6CFF]/20 text-[#6D28D9] dark:text-[#F4F5FF] shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                  : 'text-[#5A625D] dark:text-[#9EA7C7]'
              }`}
            >
              <Icon className={`w-5 h-5 ${active ? 'text-[#9B6CFF]' : ''}`} />
              <span>{item.label}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          className={`min-h-[46px] mx-0.5 rounded-xl flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-all ${
            ['assistant', 'routines', 'workouts', 'meals', 'analytics', 'rewards', 'reminders'].includes(activeTab)
              ? 'bg-[#9B6CFF]/20 text-[#6D28D9] dark:text-[#F4F5FF]'
              : 'text-[#5A625D] dark:text-[#9EA7C7]'
          }`}
        >
          <LayoutGrid className="w-5 h-5" />
          <span>More</span>
        </button>
      </nav>

      {/* Mobile glass drawer menu */}
      {mobileMenuOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex justify-end p-3"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileMenuOpen(false);
          }}
        >
          <div className="w-72 max-w-[85vw] h-full glass-dock rounded-3xl p-5 flex flex-col">
            <div className="flex items-center justify-between mb-6">
              <span className="font-display text-lg font-bold">Habitly</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close menu"
                className="p-2 text-[#5A625D]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelectTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full min-h-[44px] px-3 rounded-lg flex items-center gap-3 text-sm font-medium ${
                      active
                        ? 'bg-[#ECF3F0] dark:bg-[#1E1736] text-[#1F5E45] dark:text-[#9B6CFF]'
                        : 'text-[#5A625D] dark:text-[#9EA7C7]'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
            <div className="pt-4 border-t border-[#ECEFEC] dark:border-[#202840] space-y-2">
              <PWAInstallButton />
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onExportBackup();
                }}
                className="w-full min-h-[40px] px-3 rounded-lg border border-[#D7DDD8] dark:border-[#2F3B5C] text-xs font-medium text-[#141916] dark:text-[#F4F5FF] inline-flex items-center justify-center gap-2"
              >
                <Download className="w-3.5 h-3.5" />
                Export backup
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  backupInputRef.current?.click();
                }}
                className="w-full min-h-[40px] px-3 rounded-lg border border-[#D7DDD8] dark:border-[#2F3B5C] text-xs font-medium text-[#141916] dark:text-[#F4F5FF] inline-flex items-center justify-center gap-2"
              >
                <Upload className="w-3.5 h-3.5" />
                Restore backup
              </button>
              <p className="text-[11px] text-center text-[#6B746E] dark:text-[#6D7799] pt-1">
                Saved locally on this device
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Subtle offline note */}
      {!isOnline && (
        <div className="fixed bottom-20 lg:bottom-5 left-4 z-50 rounded-lg bg-[#1F5E45] text-white px-3.5 py-2 text-xs font-medium shadow-lg">
          Offline — local mode active
        </div>
      )}

      {/* Glass Toast alert */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-24 lg:bottom-6 right-4 lg:right-6 z-50 max-w-sm glass-dock rounded-2xl p-4 flex items-start gap-3"
        >
          <Bell className="w-4 h-4 mt-0.5 text-[#1F5E45] dark:text-[#9B6CFF] shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-[#141916] dark:text-[#F4F5FF]">
              {toast.title}
            </p>
            <p className="mt-0.5 text-xs text-[#5A625D] dark:text-[#9EA7C7] leading-relaxed">
              {toast.body}
            </p>
          </div>
          <button
            type="button"
            onClick={onDismissToast}
            aria-label="Dismiss notification"
            className="text-[#5A625D] hover:text-[#141916] dark:hover:text-[#F4F5FF]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
};
