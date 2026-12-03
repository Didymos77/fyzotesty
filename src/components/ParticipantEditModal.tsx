import { useEffect, useState } from 'react';
import { Save, UserPlus, X } from 'lucide-react';
import { detectGender } from '../engine/gender';
import type { Gender, GroupCode, Participant } from '../types/models';

export interface ParticipantFormValues {
  rank: string;
  titleBefore: string;
  lastName: string;
  firstName: string;
  serviceId: string;
  birthDateRaw: string;
  gender: Gender;
  genderSource: 'auto' | 'manual';
  group: GroupCode;
  allowException2C?: boolean;
  startNumber: number | null;
  note: string;
}

interface ParticipantEditModalProps {
  open: boolean;
  participant: Participant | null;
  sessionAllow2CDefault: boolean;
  onClose: () => void;
  onSave: (values: ParticipantFormValues) => Promise<void>;
}

export function ParticipantEditModal({
  open,
  participant,
  sessionAllow2CDefault,
  onClose,
  onSave,
}: ParticipantEditModalProps) {
  const [rank, setRank] = useState('');
  const [titleBefore, setTitleBefore] = useState('');
  const [lastName, setLastName] = useState('');
  const [firstName, setFirstName] = useState('');
  const [serviceId, setServiceId] = useState('');
  const [birthDateRaw, setBirthDateRaw] = useState('');
  const [gender, setGender] = useState<Gender>('M');
  const [genderSource, setGenderSource] = useState<'auto' | 'manual'>('auto');
  const [group, setGroup] = useState<GroupCode>('2');
  const [allow2CMode, setAllow2CMode] = useState<'inherit' | 'yes' | 'no'>('inherit');
  const [startNumberStr, setStartNumberStr] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (participant) {
      setRank(participant.rank);
      setTitleBefore(participant.titleBefore);
      setLastName(participant.lastName);
      setFirstName(participant.firstName);
      setServiceId(participant.serviceId);
      setBirthDateRaw(participant.birthDateRaw);
      setGender(participant.gender);
      setGenderSource(participant.genderSource);
      setGroup(participant.group);
      setAllow2CMode(
        participant.allowException2C === undefined
          ? 'inherit'
          : participant.allowException2C
            ? 'yes'
            : 'no',
      );
      setStartNumberStr(participant.startNumber !== null ? String(participant.startNumber) : '');
      setNote(participant.note);
    } else {
      setRank('');
      setTitleBefore('');
      setLastName('');
      setFirstName('');
      setServiceId('');
      setBirthDateRaw('');
      setGender('M');
      setGenderSource('auto');
      setGroup('2');
      setAllow2CMode('inherit');
      setStartNumberStr('');
      setNote('');
    }
  }, [open, participant]);

  if (!open) return null;

  const handleNameChange = (nextFirst: string, nextLast: string) => {
    setFirstName(nextFirst);
    setLastName(nextLast);
    if (genderSource === 'auto') {
      const detected = detectGender(nextFirst, nextLast);
      setGender(detected.gender);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lastName.trim() || !firstName.trim()) return;
    setSaving(true);
    try {
      const parsedStart = startNumberStr.trim() ? parseInt(startNumberStr.trim(), 10) : null;
      await onSave({
        rank: rank.trim(),
        titleBefore: titleBefore.trim(),
        lastName: lastName.trim(),
        firstName: firstName.trim(),
        serviceId: serviceId.trim(),
        birthDateRaw: birthDateRaw.trim(),
        gender,
        genderSource,
        group,
        allowException2C:
          allow2CMode === 'inherit' ? undefined : allow2CMode === 'yes',
        startNumber:
          parsedStart !== null && Number.isInteger(parsedStart) && parsedStart > 0
            ? parsedStart
            : null,
        note: note.trim(),
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <form
        onSubmit={handleSubmit}
        className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <UserPlus className="h-5 w-5 text-[#0f294a]" />
            <h2 className="text-lg font-bold text-slate-900">
              {participant ? 'Upravit údaje uchazeče' : 'Přidat osobu ručně'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 p-6">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-bold uppercase text-slate-600">
                Titul
              </label>
              <input
                type="text"
                value={titleBefore}
                onChange={(e) => setTitleBefore(e.target.value)}
                placeholder="Mgr., Bc."
                className="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold uppercase text-slate-600">
                Příjmení *
              </label>
              <input
                type="text"
                required
                value={lastName}
                onChange={(e) => handleNameChange(firstName, e.target.value)}
                placeholder="Novák"
                className="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold uppercase text-slate-600">
                Jméno *
              </label>
              <input
                type="text"
                required
                value={firstName}
                onChange={(e) => handleNameChange(e.target.value, lastName)}
                placeholder="Jan"
                className="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-bold uppercase text-slate-600">
                Datum narození
              </label>
              <input
                type="text"
                value={birthDateRaw}
                onChange={(e) => setBirthDateRaw(e.target.value)}
                placeholder="26.12.2000"
                className="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold uppercase text-slate-600">
                Rod (Splnil / Splnila)
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setGender('M');
                    setGenderSource('manual');
                  }}
                  className={`h-11 rounded-xl border text-sm font-bold transition ${
                    gender === 'M'
                      ? 'border-[#0f294a] bg-[#0f294a] text-white'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  Muž (Splnil)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setGender('F');
                    setGenderSource('manual');
                  }}
                  className={`h-11 rounded-xl border text-sm font-bold transition ${
                    gender === 'F'
                      ? 'border-[#0f294a] bg-[#0f294a] text-white'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  Žena (Splnila)
                </button>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold uppercase text-slate-600">
                Startovní číslo
              </label>
              <input
                type="number"
                min={1}
                max={999}
                value={startNumberStr}
                onChange={(e) => setStartNumberStr(e.target.value)}
                placeholder="auto po prezenci"
                className="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold uppercase text-slate-600">
                Skupina fyz. způsobilosti
              </label>
              <div className="grid grid-cols-4 gap-1.5">
                {(['2', '2C', '3', '4'] as GroupCode[]).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setGroup(g)}
                    className={`h-11 rounded-xl border text-sm font-bold transition ${
                      group === g
                        ? 'border-blue-700 bg-blue-700 text-white'
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {g}
                  </button>
                ))}
              </div>
            </div>

            {group === '2' && (
              <div>
                <label className="mb-1 block text-xs font-bold uppercase text-slate-600">
                  Výjimka 2C (≥ 25 b.)
                </label>
                <select
                  value={allow2CMode}
                  onChange={(e) => setAllow2CMode(e.target.value as 'inherit' | 'yes' | 'no')}
                  className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm focus:border-blue-600 focus:outline-none"
                >
                  <option value="inherit">
                    Dle termínu ({sessionAllow2CDefault ? 'Zapnuto' : 'Vypnuto'})
                  </option>
                  <option value="yes">Vždy povolit 2C pro tuto osobu</option>
                  <option value="no">Nepovolit 2C pro tuto osobu</option>
                </select>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold uppercase text-slate-600">
                Hodnost (jen policista)
              </label>
              <input
                type="text"
                value={rank}
                onChange={(e) => setRank(e.target.value)}
                placeholder="u uchazeče prázdné"
                className="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold uppercase text-slate-600">
                OEC / č. služ. průkazu (jen policista)
              </label>
              <input
                type="text"
                value={serviceId}
                onChange={(e) => setServiceId(e.target.value)}
                placeholder="u uchazeče prázdné"
                className="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold uppercase text-slate-600">
              Terénní poznámka (netiskne se na osvědčení)
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="volitelná poznámka…"
              className="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-200 px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="h-11 rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Zrušit
          </button>
          <button
            type="submit"
            disabled={saving || !lastName.trim() || !firstName.trim()}
            className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#0f294a] px-5 text-sm font-semibold text-white hover:bg-[#173a66] disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            {participant ? 'Uložit změny' : 'Přidat do seznamu'}
          </button>
        </div>
      </form>
    </div>
  );
}
