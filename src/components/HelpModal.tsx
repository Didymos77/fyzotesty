import { Fragment, useEffect, useMemo, useState, type ReactNode } from 'react';
import { CheckCircle2, HelpCircle, Search, X } from 'lucide-react';
import type { PwaState } from '../hooks/usePwa';
import {
  HELP_SECTIONS,
  filterHelpSections,
  type HelpBlock,
  type HelpSection,
  type HelpSectionId,
} from '../help/helpContent';
import { PwaUpdateButton } from './PwaUpdateButton';

interface HelpModalProps {
  open: boolean;
  onClose: () => void;
  pwa: PwaState;
  /** Sekce, která se má po otevření zobrazit. */
  initialSection?: HelpSectionId;
}

function renderInline(text: string): ReactNode {
  const parts = text.split(/(\*\*.+?\*\*|`.+?`)/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={i} className="font-semibold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code key={i} className="rounded bg-slate-100 px-1 py-0.5 text-[0.85em] text-slate-800">
          {part.slice(1, -1)}
        </code>
      );
    }
    return <Fragment key={i}>{part}</Fragment>;
  });
}

function Block({ block }: { block: HelpBlock }) {
  return (
    <div className="space-y-2">
      {block.heading && <h4 className="text-sm font-bold text-[#0f294a]">{block.heading}</h4>}
      {block.steps && (
        <ol className="list-decimal space-y-1.5 pl-5 marker:font-semibold marker:text-[#0f294a]">
          {block.steps.map((s, i) => (
            <li key={i}>{renderInline(s)}</li>
          ))}
        </ol>
      )}
      {block.bullets && (
        <ul className="list-disc space-y-1.5 pl-5 marker:text-slate-400">
          {block.bullets.map((s, i) => (
            <li key={i}>{renderInline(s)}</li>
          ))}
        </ul>
      )}
      {block.note && (
        <p className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-[13px] text-blue-950">
          {renderInline(block.note)}
        </p>
      )}
    </div>
  );
}

function SectionExtras({ id, pwa }: { id: HelpSectionId; pwa: PwaState }) {
  if (id === 'install' || id === 'offline') {
    return (
      <div className="flex flex-wrap gap-2">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
            pwa.offlineReady ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
          }`}
        >
          <CheckCircle2 className="h-4 w-4" />
          {pwa.offlineReady
            ? 'Offline cache připravena (včetně fontů PDF)'
            : 'Offline cache se inicializuje…'}
        </span>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
            pwa.isStandalone ? 'bg-blue-100 text-blue-800' : 'bg-slate-100 text-slate-700'
          }`}
        >
          {pwa.isStandalone
            ? 'Spuštěno z ikony na ploše (standalone)'
            : 'Otevřeno v běžné záložce prohlížeče'}
        </span>
        {id === 'offline' && (
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
              pwa.isOnline ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-800'
            }`}
          >
            {pwa.isOnline ? 'Právě online' : 'Právě offline'}
          </span>
        )}
      </div>
    );
  }
  if (id === 'update') {
    return <PwaUpdateButton pwa={pwa} variant="card" />;
  }
  return null;
}

function SectionCard({ section, pwa }: { section: HelpSection; pwa: PwaState }) {
  return (
    <section
      id={`help-${section.id}`}
      aria-labelledby={`help-title-${section.id}`}
      className="scroll-mt-2 space-y-3 rounded-xl border border-slate-200 bg-white p-4"
    >
      <div>
        <h3 id={`help-title-${section.id}`} className="text-base font-bold text-slate-900">
          {section.title}
        </h3>
        <p className="text-xs text-slate-500">{section.summary}</p>
      </div>
      <SectionExtras id={section.id} pwa={pwa} />
      <div className="space-y-3 text-sm leading-relaxed text-slate-700">
        {section.blocks.map((b, i) => (
          <Block key={i} block={b} />
        ))}
      </div>
    </section>
  );
}

export function HelpModal({ open, onClose, pwa, initialSection }: HelpModalProps) {
  const [query, setQuery] = useState('');
  const [activeId, setActiveId] = useState<HelpSectionId>(initialSection ?? 'start');

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActiveId(initialSection ?? 'start');
  }, [open, initialSection]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const searching = query.trim() !== '';
  const results = useMemo(() => filterHelpSections(query), [query]);

  if (!open) return null;

  const active = HELP_SECTIONS.find((s) => s.id === activeId) ?? HELP_SECTIONS[0];
  const visibleSections = searching ? results : [active];

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/60 p-2 backdrop-blur-xs sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Nápověda"
        className="flex max-h-[94vh] min-h-0 w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5">
            <HelpCircle className="h-5 w-5 text-[#0f294a]" />
            <h2 className="text-lg font-bold text-slate-900">Nápověda</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Zavřít nápovědu"
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          <aside className="shrink-0 space-y-2 border-b border-slate-200 bg-slate-50 p-3 md:w-64 md:overflow-y-auto md:border-b-0 md:border-r">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Hledat v nápovědě…"
                aria-label="Hledat v nápovědě"
                autoComplete="off"
                className="h-11 w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
            <nav
              aria-label="Sekce nápovědy"
              className="flex gap-1.5 overflow-x-auto pb-1 md:flex-col md:overflow-x-visible md:pb-0"
            >
              {HELP_SECTIONS.map((s) => {
                const matches = !searching || results.some((r) => r.id === s.id);
                const selected = !searching && s.id === active.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    disabled={!matches}
                    aria-current={selected ? 'true' : undefined}
                    onClick={() => {
                      setQuery('');
                      setActiveId(s.id);
                    }}
                    className={`min-h-10 shrink-0 rounded-lg px-3 py-2 text-left text-[13px] font-semibold md:w-full ${
                      selected
                        ? 'bg-[#0f294a] text-white'
                        : matches
                          ? 'bg-white text-slate-800 ring-1 ring-slate-200 hover:bg-slate-100 md:bg-transparent md:ring-0'
                          : 'text-slate-300'
                    }`}
                  >
                    {s.title}
                  </button>
                );
              })}
            </nav>
          </aside>

          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4 sm:p-5" tabIndex={-1}>
            {searching && (
              <p className="text-xs font-semibold text-slate-500" role="status">
                {results.length > 0
                  ? `Nalezeno sekcí: ${results.length}`
                  : 'Nic nenalezeno. Zkuste jiné slovo (např. „stopky“, „e-mail“, „šablona“).'}
              </p>
            )}
            {visibleSections.map((s) => (
              <SectionCard key={s.id} section={s} pwa={pwa} />
            ))}
            {!searching && (
              <p className="pt-1 text-xs text-slate-500">
                Úplný popis najdete také v souboru NÁVOD.md v repozitáři projektu.
              </p>
            )}
          </div>
        </div>

        <div className="flex justify-end border-t border-slate-200 px-4 py-3 sm:px-6">
          <button
            type="button"
            onClick={onClose}
            className="h-11 rounded-xl bg-[#0f294a] px-5 text-sm font-semibold text-white hover:bg-[#173a66]"
          >
            Zavřít
          </button>
        </div>
      </div>
    </div>
  );
}
