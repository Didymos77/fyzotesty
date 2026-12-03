import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownAZ,
  ArrowRight,
  Check,
  CheckCheck,
  Hash,
  Search,
  UserCheck,
  UserMinus,
  UserPlus,
  UserX,
} from 'lucide-react';
import type { AttendanceStatus, Participant } from '../types/models';
import { formatTitleAndLastName } from '../utils/format';

interface AttendanceViewProps {
  participants: Participant[];
  onSetAttendance: (participantId: string, status: AttendanceStatus) => Promise<void>;
  onMarkAllPresent: () => Promise<void>;
  onRemoveAbsent: (includePending: boolean) => Promise<void>;
  onAutoAssignStartNumbers: (sortAlphabetically: boolean) => Promise<void>;
  onUpdateStartNumber: (participantId: string, nextNumber: number | null) => Promise<void>;
  onAddWalkIn: () => void;
  onGoToField: () => void;
}

export function AttendanceView({
  participants,
  onSetAttendance,
  onMarkAllPresent,
  onRemoveAbsent,
  onAutoAssignStartNumbers,
  onUpdateStartNumber,
  onAddWalkIn,
  onGoToField,
}: AttendanceViewProps) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'pending' | 'present' | 'absent'>('all');

  const presentCount = participants.filter((p) => p.attendance === 'present').length;
  const absentCount = participants.filter((p) => p.attendance === 'absent').length;
  const pendingCount = participants.filter((p) => p.attendance === 'pending').length;
  const numberedCount = participants.filter((p) => p.startNumber !== null).length;

  // Detect duplicate manual start numbers
  const duplicateNumbers = useMemo(() => {
    const counts = new Map<number, number>();
    for (const p of participants) {
      if (p.startNumber !== null) {
        counts.set(p.startNumber, (counts.get(p.startNumber) ?? 0) + 1);
      }
    }
    const dups = new Set<number>();
    counts.forEach((c, n) => {
      if (c > 1) dups.add(n);
    });
    return dups;
  }, [participants]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return participants.filter((p) => {
      if (filter !== 'all' && p.attendance !== filter) return false;
      if (!q) return true;
      const hay = `${p.lastName} ${p.firstName} ${p.birthDateRaw} ${p.startNumber ?? ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [participants, search, filter]);

  const handleRemoveAbsentClick = () => {
    if (absentCount === 0 && pendingCount === 0) return;

    if (absentCount > 0 && pendingCount === 0) {
      if (
        window.confirm(
          `Vyřadit ${absentCount} nepřítomných uchazečů ze seznamu termínu? (Zůstanou pouze přítomní.)`,
        )
      ) {
        void onRemoveAbsent(false);
      }
      return;
    }

    if (absentCount > 0 && pendingCount > 0) {
      const alsoPending = window.confirm(
        `Máte ${absentCount} označených jako Nepřítomen a ${pendingCount} neoznačených (Čeká).\n\nOK = vyřadit nepřítomné I neoznačené (zůstane jen ${presentCount} přítomných).\nZrušit = vyřadit jen výslovně označené jako Nepřítomen (${absentCount}).`,
      );
      void onRemoveAbsent(alsoPending);
      return;
    }

    // absentCount === 0 && pendingCount > 0
    if (
      window.confirm(
        `Vyřadit ${pendingCount} neoznačených osob (zůstane pouze ${presentCount} potvrzených přítomných)?`,
      )
    ) {
      void onRemoveAbsent(true);
    }
  };

  const handleAssignNumbersClick = (sortAlphabetically: boolean) => {
    if (absentCount > 0 || pendingCount > 0) {
      const proceed = window.confirm(
        `V seznamu je ještě ${absentCount} nepřítomných a ${pendingCount} neoznačených osob.\n\nStartovní čísla se přiřadí pouze PŘÍTOMNÝM (${presentCount} osob).\nDoporučujeme nejprve vyřadit nepřítomné. Chcete přesto přiřadit čísla přítomným nyní?`,
      );
      if (!proceed) return;
    }
    void onAutoAssignStartNumbers(sortAlphabetically);
  };

  return (
    <div className="mx-auto max-w-[1440px] space-y-4 p-4 sm:p-6">
      {/* Instructions + Status KPI Banner */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-black text-slate-900">
              2. Prezence na místě (kontrola osobního dokladu) a startovní čísla
            </h2>
            <p className="text-sm text-slate-600">
              Nejrychleji: klepněte na <strong>Označit všechny přítomné</strong>, ověřte <strong>jméno a datum narození</strong> podle dokladu, u těch, kdo nepřišli, klepněte na zelené <strong>Přítomen</strong> (změní se na Nepřítomen), vyřaďte nepřítomné a přiřaďte startovní čísla / vesty.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
            <span className="rounded-xl bg-emerald-100 px-3 py-1.5 text-emerald-900">
              Přítomní: {presentCount}
            </span>
            <span className="rounded-xl bg-red-100 px-3 py-1.5 text-red-900">
              Nepřítomní: {absentCount}
            </span>
            <span className="rounded-xl bg-slate-100 px-3 py-1.5 text-slate-700">
              Čeká: {pendingCount}
            </span>
            <span className="rounded-xl bg-blue-100 px-3 py-1.5 text-blue-900">
              Čísla: {numberedCount}/{presentCount}
            </span>
          </div>
        </div>

        {/* Sequential Action Stepper Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void onMarkAllPresent()}
              disabled={participants.length === 0}
              className="inline-flex h-12 items-center gap-2 rounded-xl bg-emerald-700 px-4 text-sm font-black text-white shadow-sm hover:bg-emerald-800 disabled:opacity-40 active:scale-95 transition"
            >
              <CheckCheck className="h-5 w-5" />
              Označit všechny přítomné ({participants.length})
            </button>

            <button
              type="button"
              onClick={handleRemoveAbsentClick}
              disabled={absentCount === 0 && pendingCount === 0}
              className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-red-300 bg-red-50 px-3.5 text-xs sm:text-sm font-bold text-red-800 hover:bg-red-100 disabled:opacity-40 active:scale-95 transition"
            >
              <UserMinus className="h-4 w-4" />
              Vyřadit nepřítomné ({absentCount > 0 ? absentCount : pendingCount})
            </button>

            <button
              type="button"
              onClick={() => handleAssignNumbersClick(false)}
              disabled={presentCount === 0}
              className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-[#0f294a] px-4 text-xs sm:text-sm font-bold text-white hover:bg-[#173a66] disabled:opacity-40 active:scale-95 transition"
            >
              <Hash className="h-4 w-4 text-amber-300" />
              Automaticky přiřadit startovní čísla (1..{presentCount})
            </button>

            <button
              type="button"
              onClick={() => handleAssignNumbersClick(true)}
              disabled={presentCount === 0}
              className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-[#0f294a] bg-white px-4 text-xs sm:text-sm font-bold text-[#0f294a] hover:bg-slate-50 disabled:opacity-40 active:scale-95 transition"
            >
              <ArrowDownAZ className="h-4 w-4" />
              Přiřadit čísla podle abecedy
            </button>

            <button
              type="button"
              onClick={onAddWalkIn}
              className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              <UserPlus className="h-4 w-4" />
              Doplnit osobu
            </button>
          </div>

          <button
            type="button"
            onClick={onGoToField}
            disabled={participants.length === 0}
            className="inline-flex h-11 items-center gap-2 rounded-xl bg-emerald-700 px-5 text-sm font-bold text-white shadow-sm hover:bg-emerald-800 disabled:opacity-40 active:scale-95 transition"
          >
            Přejít do terénu
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        {duplicateNumbers.size > 0 && (
          <div className="flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm font-semibold text-amber-900">
            <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600" />
            Pozor: duplicitní startovní číslo ({Array.from(duplicateNumbers).join(', ')}). Opravte ručně nebo znovu automaticky přečíslujte.
          </div>
        )}
      </section>

      {/* Search & Filter bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Hledat příjmení, jméno, datum narození nebo číslo…"
            className="h-11 w-full rounded-xl border border-slate-300 bg-white pl-10 pr-3 text-sm focus:border-blue-600 focus:outline-none"
          />
        </div>

        <div className="inline-flex rounded-xl bg-white p-1 border border-slate-200">
          {(
            [
              { id: 'all', label: `Všichni (${participants.length})` },
              { id: 'pending', label: `Čeká (${pendingCount})` },
              { id: 'present', label: `Přítomní (${presentCount})` },
              { id: 'absent', label: `Nepřítomní (${absentCount})` },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`h-9 rounded-lg px-3 text-xs font-bold transition ${
                filter === f.id
                  ? 'bg-[#0f294a] text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* High-contrast ID Verification Cards / Rows */}
      {participants.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-slate-600">
          Nejprve naimportujte nebo přidejte účastníky v kroku <strong>1. Seznam & Import</strong>.
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((p) => {
            const isDup = p.startNumber !== null && duplicateNumbers.has(p.startNumber);
            return (
              <div
                key={p.id}
                className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 p-3.5 sm:p-4 transition ${
                  p.attendance === 'present'
                    ? 'border-emerald-300 bg-emerald-50/40'
                    : p.attendance === 'absent'
                      ? 'border-red-200 bg-red-50/50 opacity-80'
                      : 'border-slate-200 bg-white'
                }`}
              >
                {/* Left: Start number (manual editable) + Large Name + Prominent Birth Date for ID check */}
                <div className="flex items-center gap-3 sm:gap-4 min-w-0 flex-1">
                  <div className="flex flex-col items-center">
                    <label
                      htmlFor={`bib-${p.id}`}
                      className="text-[10px] font-bold uppercase text-slate-500"
                    >
                      St. č.
                    </label>
                    <input
                      id={`bib-${p.id}`}
                      type="number"
                      min={1}
                      max={999}
                      value={p.startNumber ?? ''}
                      placeholder="—"
                      onChange={(e) => {
                        const raw = e.target.value.trim();
                        if (!raw) {
                          void onUpdateStartNumber(p.id, null);
                          return;
                        }
                        const num = parseInt(raw, 10);
                        if (Number.isInteger(num) && num > 0) {
                          void onUpdateStartNumber(p.id, num);
                        }
                      }}
                      className={`h-12 w-16 rounded-xl border-2 text-center text-lg font-black tabular-nums focus:outline-none ${
                        isDup
                          ? 'border-amber-500 bg-amber-100 text-amber-950'
                          : p.startNumber !== null
                            ? 'border-[#0f294a] bg-[#0f294a] text-white'
                            : 'border-slate-300 bg-white text-slate-700'
                      }`}
                    />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                      <span
                        className={`text-lg sm:text-xl font-black tracking-tight ${
                          p.attendance === 'absent'
                            ? 'line-through text-slate-500'
                            : 'text-slate-900'
                        }`}
                      >
                        {formatTitleAndLastName(p.titleBefore, p.lastName)} {p.firstName}
                      </span>
                      <span className="rounded-md bg-slate-200/80 px-2 py-0.5 text-xs font-bold text-slate-700">
                        Sk. {p.group}
                      </span>
                      <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-xs font-semibold text-slate-600">
                        {p.gender === 'F' ? 'Žena' : 'Muž'}
                      </span>
                    </div>

                    {/* Prominent Birth Date for fast comparison with ID card */}
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-sm">
                      <span className="text-xs font-semibold uppercase text-slate-500">
                        Datum nar. (doklad):
                      </span>
                      <span className="rounded-lg bg-amber-100/90 border border-amber-300 px-2.5 py-0.5 text-base font-black tracking-wide text-slate-900 tabular-nums">
                        {p.birthDateRaw || 'CHYBÍ'}
                      </span>
                      {p.serviceId && (
                        <span className="text-xs text-slate-500">OEC: {p.serviceId}</span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Right: Large Touch Check-in Buttons */}
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      void onSetAttendance(
                        p.id,
                        p.attendance === 'present' ? 'absent' : 'present',
                      )
                    }
                    className={`inline-flex h-12 min-w-[122px] items-center justify-center gap-1.5 rounded-xl px-4 text-sm font-bold transition active:scale-95 ${
                      p.attendance === 'present'
                        ? 'bg-emerald-700 text-white shadow-sm'
                        : 'border-2 border-emerald-300 bg-white text-emerald-800 hover:bg-emerald-50'
                    }`}
                  >
                    {p.attendance === 'present' ? (
                      <Check className="h-5 w-5" />
                    ) : (
                      <UserCheck className="h-4 w-4" />
                    )}
                    Přítomen
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      void onSetAttendance(
                        p.id,
                        p.attendance === 'absent' ? 'pending' : 'absent',
                      )
                    }
                    className={`inline-flex h-12 min-w-[122px] items-center justify-center gap-1.5 rounded-xl px-4 text-sm font-bold transition active:scale-95 ${
                      p.attendance === 'absent'
                        ? 'bg-red-700 text-white shadow-sm'
                        : 'border-2 border-red-200 bg-white text-red-700 hover:bg-red-50'
                    }`}
                  >
                    <UserX className="h-4 w-4" />
                    Nepřítomen
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
