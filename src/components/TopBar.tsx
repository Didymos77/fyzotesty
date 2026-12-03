import {
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  FileSpreadsheet,
  HelpCircle,
  RefreshCw,
  Settings,
  Timer,
  Users,
  WifiOff,
} from 'lucide-react';
import type { PwaState } from '../hooks/usePwa';
import type { TestSession } from '../types/models';
import { formatCzechDate } from '../utils/format';

export type SessionTab = 'import' | 'attendance' | 'field' | 'results';

interface TopBarProps {
  session: TestSession;
  activeTab: SessionTab;
  onSelectTab: (tab: SessionTab) => void;
  onBackHome: () => void;
  onOpenSettings: () => void;
  onOpenHelp: () => void;
  pwa: PwaState;
  counts: {
    total: number;
    present: number;
    numbered: number;
    completed: number;
  };
}

export function TopBar({
  session,
  activeTab,
  onSelectTab,
  onBackHome,
  onOpenSettings,
  onOpenHelp,
  pwa,
  counts,
}: TopBarProps) {
  const tabs: { id: SessionTab; label: string; shortLabel: string; icon: typeof Users; badge?: string }[] = [
    {
      id: 'import',
      label: '1. Seznam & Import',
      shortLabel: '1. Seznam',
      icon: Users,
      badge: String(counts.total),
    },
    {
      id: 'attendance',
      label: '2. Prezence & Čísla',
      shortLabel: '2. Prezence',
      icon: ClipboardCheck,
      badge: counts.total > 0 ? `${counts.present}/${counts.total}` : undefined,
    },
    {
      id: 'field',
      label: '3. Terén (disciplíny)',
      shortLabel: '3. Terén',
      icon: Timer,
      badge: counts.total > 0 ? `${counts.completed}/${counts.total}` : undefined,
    },
    {
      id: 'results',
      label: '4. Výsledky & Export',
      shortLabel: '4. Výsledky',
      icon: FileSpreadsheet,
    },
  ];

  return (
    <header className="sticky top-0 z-30 bg-[#0f294a] text-white shadow-md safe-top">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2 px-3 py-2.5 sm:px-4">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex h-11 items-center gap-1.5 rounded-lg bg-white/10 px-3 text-sm font-semibold hover:bg-white/20 active:scale-95 transition shrink-0"
          >
            <ArrowLeft className="h-4 w-4" />
            <span className="hidden sm:inline">Termíny</span>
          </button>
          <div className="min-w-0">
            <h1 className="truncate text-base font-bold leading-tight">{session.title}</h1>
            <p className="truncate text-xs text-blue-200">
              {formatCzechDate(session.testDate)} • {session.chairperson}
              {session.allowException2CDefault ? ' • Výjimka 2C zapnuta' : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span
            title={
              pwa.offlineReady
                ? 'Všechny soubory a fonty jsou uloženy offline'
                : 'Načítání offline mezipaměti…'
            }
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${
              pwa.offlineReady
                ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/30'
                : 'bg-amber-500/20 text-amber-200 border border-amber-400/30'
            }`}
          >
            {pwa.isOnline ? (
              <CheckCircle2 className="h-3.5 w-3.5" />
            ) : (
              <WifiOff className="h-3.5 w-3.5" />
            )}
            <span className="hidden md:inline">
              {pwa.isOnline
                ? pwa.offlineReady
                  ? 'Offline připraveno'
                  : 'Připravuji offline…'
                : 'Režim offline'}
            </span>
          </span>

          {pwa.needRefresh && (
            <button
              type="button"
              onClick={pwa.applyUpdate}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-amber-400 px-3 text-xs font-bold text-slate-900 hover:bg-amber-300"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Aktualizovat
            </button>
          )}

          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Nastavení útvaru a tisku"
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-white/10 hover:bg-white/20"
          >
            <Settings className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={onOpenHelp}
            aria-label="Nápověda k offline režimu a iPadu"
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-white/10 hover:bg-white/20"
          >
            <HelpCircle className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Main 4-step workflow navigation bar */}
      <nav className="border-t border-white/15 bg-[#0b1f39]">
        <div className="mx-auto grid max-w-[1440px] grid-cols-4 gap-1 px-2 py-1.5 sm:px-4">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectTab(tab.id)}
                className={`flex min-h-[46px] items-center justify-center gap-2 rounded-lg px-2 py-2 text-xs sm:text-sm font-semibold transition ${
                  active
                    ? 'bg-white text-[#0f294a] shadow-sm'
                    : 'text-blue-100 hover:bg-white/10'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="hidden lg:inline">{tab.label}</span>
                <span className="lg:hidden truncate">{tab.shortLabel}</span>
                {tab.badge && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums ${
                      active ? 'bg-blue-100 text-[#0f294a]' : 'bg-white/15 text-white'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>
    </header>
  );
}
