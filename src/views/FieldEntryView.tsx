import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Search,
  SkipForward,
  Timer,
} from 'lucide-react';
import { GroupStopwatchModal } from '../components/GroupStopwatchModal';
import { NumericKeypad } from '../components/NumericKeypad';
import { sortParticipantsForField } from '../db/database';
import {
  ACTIVE_DISCIPLINES,
  calculateDisciplinePoints,
  evaluateParticipant,
  formatRunSeconds,
  formatShuttleTenths,
  isDisciplineRequiredForGroup,
  SCORING_CONFIG,
} from '../engine/scoring';
import type { DisciplineId, Participant, Performances, TestSession } from '../types/models';
import { formatTitleAndLastName } from '../utils/format';

interface FieldEntryViewProps {
  session: TestSession;
  participants: Participant[];
  onChangeDiscipline: (disciplineId: DisciplineId) => Promise<void>;
  onSavePerformance: (
    participantId: string,
    disciplineId: DisciplineId,
    perf: Performances[DisciplineId] | undefined,
  ) => Promise<void>;
  onToast: (
    text: string,
    tone?: 'success' | 'info' | 'warning',
    action?: { label: string; onClick: () => void },
  ) => void;
  onGoToResults: () => void;
}

export function FieldEntryView({
  session,
  participants,
  onChangeDiscipline,
  onSavePerformance,
  onToast,
  onGoToResults,
}: FieldEntryViewProps) {
  const activeDiscipline = session.activeDiscipline || 'test_1';

  // Field queue excludes explicitly absent participants, ordered by startNumber then order
  const orderedParticipants = useMemo(
    () => sortParticipantsForField(participants.filter((p) => p.attendance !== 'absent')),
    [participants],
  );

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [onlyMissing, setOnlyMissing] = useState(false);
  const [stopwatchOpen, setStopwatchOpen] = useState(false);

  // Pick a valid active participant whenever discipline or list changes
  useEffect(() => {
    if (orderedParticipants.length === 0) {
      setSelectedId(null);
      return;
    }
    const current = orderedParticipants.find((p) => p.id === selectedId);
    if (current && isDisciplineRequiredForGroup(activeDiscipline, current.group)) {
      return;
    }
    const firstMissing = orderedParticipants.find(
      (p) =>
        isDisciplineRequiredForGroup(activeDiscipline, p.group) &&
        p.performances[activeDiscipline] === undefined,
    );
    const firstEligible = orderedParticipants.find((p) =>
      isDisciplineRequiredForGroup(activeDiscipline, p.group),
    );
    setSelectedId((firstMissing ?? firstEligible ?? orderedParticipants[0]).id);
  }, [activeDiscipline, orderedParticipants, selectedId]);

  const activeParticipant =
    orderedParticipants.find((p) => p.id === selectedId) ?? orderedParticipants[0] ?? null;

  // Progress counts per discipline
  const disciplineStats = useMemo(() => {
    const map = {} as Record<DisciplineId, { done: number; total: number }>;
    for (const d of ACTIVE_DISCIPLINES) {
      const eligible = orderedParticipants.filter((p) => isDisciplineRequiredForGroup(d, p.group));
      const done = eligible.filter((p) => p.performances[d] !== undefined).length;
      map[d] = { done, total: eligible.length };
    }
    return map;
  }, [orderedParticipants]);

  const filteredQueue = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orderedParticipants.filter((p) => {
      const required = isDisciplineRequiredForGroup(activeDiscipline, p.group);
      if (onlyMissing && (!required || p.performances[activeDiscipline] !== undefined)) {
        return false;
      }
      if (!q) return true;
      const hay = `${p.startNumber ?? ''} ${p.lastName} ${p.firstName}`.toLowerCase();
      return hay.includes(q);
    });
  }, [orderedParticipants, search, onlyMissing, activeDiscipline]);

  const findNextTargetId = (fromId: string, updatedId: string): string | null => {
    const idx = orderedParticipants.findIndex((p) => p.id === fromId);
    if (idx === -1) return null;
    const len = orderedParticipants.length;

    // 1) Next participant after current who requires this discipline and has no recorded value
    for (let step = 1; step < len; step++) {
      const cand = orderedParticipants[(idx + step) % len];
      if (
        cand.id !== updatedId &&
        isDisciplineRequiredForGroup(activeDiscipline, cand.group) &&
        cand.performances[activeDiscipline] === undefined
      ) {
        return cand.id;
      }
    }
    // 2) Otherwise just advance to the next eligible participant in sequence
    for (let step = 1; step < len; step++) {
      const cand = orderedParticipants[(idx + step) % len];
      if (isDisciplineRequiredForGroup(activeDiscipline, cand.group)) {
        return cand.id;
      }
    }
    return null;
  };

  const stepRelative = (delta: -1 | 1) => {
    if (!activeParticipant || orderedParticipants.length === 0) return;
    const idx = orderedParticipants.findIndex((p) => p.id === activeParticipant.id);
    if (idx === -1) return;
    const len = orderedParticipants.length;
    for (let step = 1; step <= len; step++) {
      const nextIdx = (idx + delta * step + len) % len;
      const cand = orderedParticipants[nextIdx];
      if (isDisciplineRequiredForGroup(activeDiscipline, cand.group)) {
        setSelectedId(cand.id);
        return;
      }
    }
  };

  const handleSaveNumeric = async (rawInt: number) => {
    if (!activeParticipant) return;
    const savedPerson = activeParticipant;
    let perf: Performances[DisciplineId];
    let displayStr = '';

    if (activeDiscipline === 'test_1') {
      perf = { tenthsSec: rawInt, status: 'ok' };
      displayStr = `${formatShuttleTenths(rawInt)} s`;
    } else if (activeDiscipline === 'test_3' || activeDiscipline === 'test_4') {
      perf = { reps: rawInt, status: 'ok' };
      displayStr = `${rawInt}`;
    } else {
      perf = { totalSec: rawInt, status: 'ok' };
      displayStr = formatRunSeconds(rawInt);
    }

    const pts = calculateDisciplinePoints(activeDiscipline, rawInt);
    await onSavePerformance(savedPerson.id, activeDiscipline, perf);

    const nextId = findNextTargetId(savedPerson.id, savedPerson.id);
    if (nextId) {
      setSelectedId(nextId);
    }

    const bib = savedPerson.startNumber !== null ? `#${savedPerson.startNumber} ` : '';
    onToast(`${bib}${savedPerson.lastName}: ${displayStr} (${pts} b.) – uloženo`, 'success', {
      label: 'Zpět na něj',
      onClick: () => setSelectedId(savedPerson.id),
    });
  };

  const handleSaveDnsDnf = async () => {
    if (!activeParticipant) return;
    const savedPerson = activeParticipant;
    let perf: Performances[DisciplineId];
    if (activeDiscipline === 'test_1') perf = { tenthsSec: 0, status: 'dns_dnf' };
    else if (activeDiscipline === 'test_3' || activeDiscipline === 'test_4')
      perf = { reps: 0, status: 'dns_dnf' };
    else perf = { totalSec: 0, status: 'dns_dnf' };

    await onSavePerformance(savedPerson.id, activeDiscipline, perf);
    const nextId = findNextTargetId(savedPerson.id, savedPerson.id);
    if (nextId) setSelectedId(nextId);

    onToast(`${savedPerson.lastName}: DNS / DNF (0 b.) – uloženo`, 'warning', {
      label: 'Zpět na něj',
      onClick: () => setSelectedId(savedPerson.id),
    });
  };

  const handleClear = async () => {
    if (!activeParticipant) return;
    await onSavePerformance(activeParticipant.id, activeDiscipline, undefined);
    onToast(`${activeParticipant.lastName}: výkon vymazán`, 'info');
  };

  const activeEval = activeParticipant ? evaluateParticipant(activeParticipant, session) : null;
  const activeRequiresDiscipline = activeParticipant
    ? isDisciplineRequiredForGroup(activeDiscipline, activeParticipant.group)
    : false;

  const currentDiscIdx = ACTIVE_DISCIPLINES.indexOf(activeDiscipline);
  const nextDiscipline =
    currentDiscIdx >= 0 && currentDiscIdx < ACTIVE_DISCIPLINES.length - 1
      ? ACTIVE_DISCIPLINES[currentDiscIdx + 1]
      : null;

  const allDoneInCurrent =
    disciplineStats[activeDiscipline].total > 0 &&
    disciplineStats[activeDiscipline].done === disciplineStats[activeDiscipline].total;

  return (
    <div className="mx-auto flex h-[calc(100vh-128px)] max-w-[1440px] flex-col gap-3 p-3 sm:p-4">
      {/* Top 4 Discipline Switcher Tabs */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 shrink-0">
        {ACTIVE_DISCIPLINES.map((discId, idx) => {
          const cfg = SCORING_CONFIG.disciplines[discId];
          const stat = disciplineStats[discId];
          const active = discId === activeDiscipline;
          const complete = stat.total > 0 && stat.done === stat.total;
          return (
            <button
              key={discId}
              type="button"
              onClick={() => void onChangeDiscipline(discId)}
              className={`flex min-h-[54px] items-center justify-between gap-2 rounded-xl border-2 px-3.5 py-2 text-left transition active:scale-[0.98] ${
                active
                  ? 'border-[#0f294a] bg-[#0f294a] text-white shadow-md'
                  : complete
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-950 hover:bg-emerald-100'
                    : 'border-slate-200 bg-white text-slate-800 hover:border-blue-300'
              }`}
            >
              <div className="min-w-0">
                <div className="text-[11px] font-bold uppercase opacity-75">
                  Disciplína {idx + 1}
                </div>
                <div className="truncate text-sm sm:text-base font-black">{cfg.shortLabel}</div>
              </div>
              <span
                className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-black tabular-nums ${
                  active
                    ? 'bg-white/20 text-white'
                    : complete
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-100 text-slate-700'
                }`}
              >
                {complete && <CheckCircle2 className="h-3.5 w-3.5" />}
                {stat.done}/{stat.total}
              </span>
            </button>
          );
        })}
      </div>

      {orderedParticipants.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-slate-600">
          V termínu nejsou žádní přítomní účastníci. Přidejte je v kroku 1 nebo zkontrolujte prezenci v kroku 2.
        </div>
      ) : (
        /* iPad Split View: Left Queue (~38%) + Right Active Participant & Keypad (~62%) */
        <div className="grid flex-1 min-h-0 grid-cols-1 gap-3 lg:grid-cols-12">
          {/* LEFT QUEUE */}
          <div className="flex min-h-[260px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs lg:col-span-5">
            <div className="flex items-center gap-2 border-b border-slate-200 bg-slate-50 p-2.5">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Číslo nebo jméno…"
                  className="h-10 w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={() => setOnlyMissing((v) => !v)}
                className={`h-10 shrink-0 rounded-xl px-3 text-xs font-bold border transition ${
                  onlyMissing
                    ? 'border-blue-700 bg-blue-700 text-white'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                {onlyMissing ? 'Jen nezadaní' : 'Všichni'}
              </button>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
              {filteredQueue.map((p) => {
                const ev = evaluateParticipant(p, session);
                const detail = ev.disciplines[activeDiscipline];
                const isSelected = p.id === activeParticipant?.id;
                const notRequired = !detail.required;

                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedId(p.id)}
                    className={`flex w-full items-center justify-between gap-2.5 px-3 py-2.5 text-left transition ${
                      isSelected
                        ? 'bg-blue-50 ring-2 ring-inset ring-blue-600'
                        : notRequired
                          ? 'bg-slate-50/80 opacity-60 hover:opacity-80'
                          : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`inline-flex h-9 min-w-[38px] shrink-0 items-center justify-center rounded-lg px-1.5 text-sm font-black tabular-nums ${
                          isSelected
                            ? 'bg-[#0f294a] text-white'
                            : p.startNumber !== null
                              ? 'bg-slate-800 text-white'
                              : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        {p.startNumber !== null ? `#${p.startNumber}` : p.order}
                      </span>
                      <div className="min-w-0">
                        <div className="truncate text-sm font-bold text-slate-900">
                          {p.lastName} {p.firstName}
                        </div>
                        <div className="flex items-center gap-1.5 text-xs text-slate-500">
                          <span className="font-semibold">Sk. {p.group}</span>
                          {notRequired && (
                            <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
                              Sk. {p.group} – nekoná
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="shrink-0 text-right tabular-nums">
                      {notRequired ? (
                        <span className="text-xs font-medium text-slate-400">přeskočeno</span>
                      ) : detail.recorded ? (
                        <div>
                          <div className="text-sm font-bold text-slate-900">
                            {detail.formattedPerformance}
                          </div>
                          <div
                            className={`text-xs font-black ${
                              detail.meetsMinPerTest ? 'text-emerald-700' : 'text-red-700'
                            }`}
                          >
                            {detail.points} b.
                          </div>
                        </div>
                      ) : (
                        <span className="rounded-lg bg-amber-100 px-2 py-1 text-xs font-bold text-amber-900">
                          nezadáno
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* RIGHT ACTIVE PARTICIPANT & KEYPAD */}
          <div className="flex flex-col gap-3 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs lg:col-span-7">
            {activeParticipant && activeEval && (
              <>
                {/* Active participant header */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-14 min-w-[56px] shrink-0 items-center justify-center rounded-2xl bg-[#0f294a] px-2.5 text-2xl font-black text-amber-300 tabular-nums shadow-xs">
                      {activeParticipant.startNumber !== null
                        ? `#${activeParticipant.startNumber}`
                        : activeParticipant.order}
                    </div>
                    <div className="min-w-0">
                      <h2 className="truncate text-xl sm:text-2xl font-black text-slate-900">
                        {formatTitleAndLastName(
                          activeParticipant.titleBefore,
                          activeParticipant.lastName,
                        )}{' '}
                        {activeParticipant.firstName}
                      </h2>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs font-bold">
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-slate-700">
                          Skupina {activeParticipant.group}
                        </span>
                        <span className="rounded-md bg-blue-50 px-2 py-0.5 text-blue-900 tabular-nums">
                          Dosud: {activeEval.totalPoints} b.
                        </span>
                        <span
                          className={`rounded-md px-2 py-0.5 ${
                            activeEval.status === 'passed'
                              ? 'bg-emerald-100 text-emerald-900'
                              : activeEval.status === 'failed'
                                ? 'bg-red-100 text-red-900'
                                : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {activeEval.verdictLabel}
                          {activeEval.passedVia2C ? ' (2C)' : ''}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Quick Prev / Next participant buttons */}
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => stepRelative(-1)}
                      aria-label="Předchozí uchazeč"
                      className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 active:scale-95"
                    >
                      <ChevronLeft className="h-5 w-5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => stepRelative(1)}
                      aria-label="Další uchazeč"
                      className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 active:scale-95"
                    >
                      <ChevronRight className="h-5 w-5" />
                    </button>
                  </div>
                </div>

                {/* All done banner for current discipline */}
                {allDoneInCurrent && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-900">
                    <span className="font-bold">
                      Disciplína „{SCORING_CONFIG.disciplines[activeDiscipline].shortLabel}“ je kompletně zadána!
                    </span>
                    {nextDiscipline ? (
                      <button
                        type="button"
                        onClick={() => void onChangeDiscipline(nextDiscipline)}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-700 px-3 text-xs font-bold text-white hover:bg-emerald-800"
                      >
                        Další: {SCORING_CONFIG.disciplines[nextDiscipline].shortLabel}
                        <ArrowRight className="h-4 w-4" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={onGoToResults}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0f294a] px-3 text-xs font-bold text-white hover:bg-[#173a66]"
                      >
                        Přejít na 4. Výsledky & Export
                        <ArrowRight className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                )}

                {/* Keypad or Skip Notice (when Group 3/4 is selected during Push-ups) */}
                {activeRequiresDiscipline ? (
                  <NumericKeypad
                    disciplineId={activeDiscipline}
                    participant={activeParticipant}
                    group={activeParticipant.group}
                    onSaveValue={(val) => void handleSaveNumeric(val)}
                    onSaveDnsDnf={() => void handleSaveDnsDnf()}
                    onClearPerformance={() => void handleClear()}
                    onOpenGroupStopwatch={
                      activeDiscipline === 'test_5' ? () => setStopwatchOpen(true) : undefined
                    }
                  />
                ) : (
                  <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50 p-8 text-center">
                    <SkipForward className="mb-3 h-10 w-10 text-slate-400" />
                    <h3 className="text-lg font-bold text-slate-800">
                      Skupina {activeParticipant.group} disciplínu „
                      {SCORING_CONFIG.disciplines[activeDiscipline].shortLabel}“ nekoná
                    </h3>
                    <p className="mt-1 max-w-md text-sm text-slate-600">
                      Podle ZPPP č. 100/2012 se kliky u 3. a 4. skupiny neprovádějí a nezapočítávají do součtu bodů.
                    </p>
                    <button
                      type="button"
                      onClick={() => stepRelative(1)}
                      className="mt-4 inline-flex h-11 items-center gap-2 rounded-xl bg-[#0f294a] px-5 text-sm font-bold text-white hover:bg-[#173a66]"
                    >
                      Přeskočit na dalšího uchazeče
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* Group Stopwatch Modal for 1000m Run */}
      <GroupStopwatchModal
        open={stopwatchOpen}
        participants={orderedParticipants}
        onClose={() => setStopwatchOpen(false)}
        onRecordFinish={async (participantId, totalSec) => {
          await onSavePerformance(participantId, 'test_5', { totalSec, status: 'ok' });
        }}
        onClearFinish={async (participantId) => {
          await onSavePerformance(participantId, 'test_5', undefined);
        }}
      />

      {/* Quick floating button when on test_5 on smaller screens */}
      {activeDiscipline === 'test_5' && !stopwatchOpen && orderedParticipants.length > 0 && (
        <button
          type="button"
          onClick={() => setStopwatchOpen(true)}
          className="fixed bottom-5 right-5 z-20 inline-flex h-12 items-center gap-2 rounded-full bg-indigo-700 px-4 text-sm font-bold text-white shadow-lg hover:bg-indigo-800 lg:hidden"
        >
          <Timer className="h-4 w-4" />
          Stopky 1000 m
        </button>
      )}
    </div>
  );
}
