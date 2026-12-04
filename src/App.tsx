import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { HelpModal } from './components/HelpModal';
import type { HelpSectionId } from './help/helpContent';
import { ImportModal } from './components/ImportModal';
import {
  ParticipantEditModal,
  type ParticipantFormValues,
} from './components/ParticipantEditModal';
import { SettingsModal } from './components/SettingsModal';
import { Toast, type ToastMessage } from './components/Toast';
import { type SessionTab, TopBar } from './components/TopBar';
import {
  createSession,
  db,
  DEFAULT_SETTINGS,
  deleteSession,
  getOrCreateSettings,
  restoreSessionBackup,
  saveSettings,
  type SessionBackupPayload,
  touchSessionUpdated,
  updateSession,
} from './db/database';
import { evaluateParticipant } from './engine/scoring';
import { isStoredStopwatchRunning } from './engine/stopwatch';
import { usePwa } from './hooks/usePwa';
import { type ImportedRowPreview, previewRowsToParticipants } from './io/importer';
import type {
  AttendanceStatus,
  DisciplineId,
  Gender,
  GroupCode,
  Participant,
  Performances,
  TestSession,
} from './types/models';
import { createUuid } from './utils/format';
import { AttendanceView } from './views/AttendanceView';
import { FieldEntryView } from './views/FieldEntryView';
import { HomeView, type SessionSummaryRow } from './views/HomeView';
import { ResultsExportView } from './views/ResultsExportView';
import { RosterImportView } from './views/RosterImportView';

export function App() {
  const pwa = usePwa();
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<SessionTab>('import');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [helpSection, setHelpSection] = useState<HelpSectionId | undefined>(undefined);
  const openHelp = (section?: HelpSectionId) => {
    setHelpSection(section);
    setHelpOpen(true);
  };
  const [importOpen, setImportOpen] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editingParticipant, setEditingParticipant] = useState<Participant | null>(null);
  const [walkInDefaultPresent, setWalkInDefaultPresent] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback(
    (
      text: string,
      tone: 'success' | 'info' | 'warning' = 'success',
      action?: { label: string; onClick: () => void },
    ) => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      setToast({
        id: createUuid(),
        text,
        tone,
        actionLabel: action?.label,
        onAction: action?.onClick,
      });
      toastTimerRef.current = window.setTimeout(() => {
        setToast(null);
      }, 4500);
    },
    [],
  );

  // Initialize default settings once on boot
  useEffect(() => {
    void getOrCreateSettings();
  }, []);

  const settings = useLiveQuery(() => db.settings.get('default'), []) ?? DEFAULT_SETTINGS;

  const allSessions = useLiveQuery(
    () => db.sessions.orderBy('updatedAt').reverse().toArray(),
    [],
  ) ?? [];

  const allParticipants = useLiveQuery(() => db.participants.toArray(), []) ?? [];

  const sessionSummaries: SessionSummaryRow[] = useMemo(() => {
    const bySession = new Map<string, Participant[]>();
    for (const p of allParticipants) {
      const list = bySession.get(p.sessionId);
      if (list) list.push(p);
      else bySession.set(p.sessionId, [p]);
    }
    return allSessions.map((session) => {
      const list = (bySession.get(session.id) ?? []).filter((p) => p.attendance !== 'absent');
      const completedCount = list.filter(
        (p) => evaluateParticipant(p, session).status !== 'incomplete',
      ).length;
      return {
        session,
        participantCount: list.length,
        completedCount,
      };
    });
  }, [allSessions, allParticipants]);

  const activeSession = useLiveQuery(
    () => (activeSessionId ? db.sessions.get(activeSessionId) : undefined),
    [activeSessionId],
  );

  const sessionParticipants = useLiveQuery(
    () =>
      activeSessionId
        ? db.participants.where('sessionId').equals(activeSessionId).sortBy('order')
        : [],
    [activeSessionId],
  ) ?? [];

  const navCounts = useMemo(() => {
    const total = sessionParticipants.length;
    const present = sessionParticipants.filter((p) => p.attendance === 'present').length;
    const numbered = sessionParticipants.filter((p) => p.startNumber !== null).length;
    const completed = activeSession
      ? sessionParticipants.filter(
          (p) =>
            p.attendance !== 'absent' &&
            evaluateParticipant(p, activeSession).status !== 'incomplete',
        ).length
      : 0;
    return { total, present, numbered, completed };
  }, [sessionParticipants, activeSession]);

  const confirmLeaveRunningStopwatch = (): boolean => {
    if (activeTab !== 'field' || !activeSessionId) return true;
    if (!isStoredStopwatchRunning(activeSessionId, Date.now())) return true;
    return window.confirm(
      'Hromadné stopky 1000 m právě běží. Čas ani kola se neztratí (stopky poběží dál na pozadí), ale dokud se nevrátíte do kroku 3. Terén, nelze zapisovat doběhy.\n\nOpravdu odejít z kroku 3?',
    );
  };

  const handleSelectTab = (tab: SessionTab) => {
    if (tab === activeTab) return;
    if (!confirmLeaveRunningStopwatch()) return;
    setActiveTab(tab);
  };

  const handleCreateSession = async (data: {
    title: string;
    testDate: string;
    chairperson: string;
    allowException2CDefault: boolean;
  }) => {
    const created = await createSession(data);
    setActiveSessionId(created.id);
    setActiveTab('import');
    showToast(`Termín „${created.title}“ vytvořen.`);
  };

  const handleRestoreBackup = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as SessionBackupPayload;
      const restored = await restoreSessionBackup(parsed);
      setActiveSessionId(restored.id);
      setActiveTab('results');
      showToast(`Záloha „${restored.title}“ úspěšně obnovena.`);
    } catch (err) {
      showToast(
        `Nepodařilo se obnovit zálohu: ${err instanceof Error ? err.message : 'neplatný JSON'}`,
        'warning',
      );
    }
  };

  const handleUpdateActiveSession = async (patch: Partial<TestSession>) => {
    if (!activeSessionId) return;
    await updateSession(activeSessionId, patch);
  };

  const handleImportConfirm = async (payload: {
    rows: ImportedRowPreview[];
    importPerformances: boolean;
    detectedTestDateIso: string | null;
    applyDetectedTestDate: boolean;
  }) => {
    if (!activeSessionId) return;
    const maxOrder = sessionParticipants.reduce((m, p) => Math.max(m, p.order), 0);
    const toInsert = previewRowsToParticipants(
      payload.rows,
      activeSessionId,
      maxOrder + 1,
      payload.importPerformances,
    );

    await db.transaction('rw', db.participants, db.sessions, async () => {
      await db.participants.bulkAdd(toInsert);
      const sessionPatch: Partial<TestSession> = { updatedAt: new Date().toISOString() };
      if (payload.applyDetectedTestDate && payload.detectedTestDateIso) {
        sessionPatch.testDate = payload.detectedTestDateIso;
      }
      await db.sessions.update(activeSessionId, sessionPatch);
    });

    showToast(
      `Naimportováno ${toInsert.length} osob. Pokračujte na 2. Prezenci pro kontrolu dokladů.`,
    );
  };

  const handleSaveParticipantForm = async (values: ParticipantFormValues) => {
    if (!activeSessionId) return;
    const now = new Date().toISOString();

    if (editingParticipant) {
      await db.participants.update(editingParticipant.id, {
        ...values,
        genderUncertain: false,
        updatedAt: now,
      });
      await touchSessionUpdated(activeSessionId);
      showToast(`Údaje pro ${values.lastName} ${values.firstName} uloženy.`);
    } else {
      const maxOrder = sessionParticipants.reduce((m, p) => Math.max(m, p.order), 0);
      const newP: Participant = {
        id: createUuid(),
        sessionId: activeSessionId,
        order: maxOrder + 1,
        startNumber: values.startNumber,
        attendance: walkInDefaultPresent ? 'present' : 'pending',
        rank: values.rank,
        titleBefore: values.titleBefore,
        lastName: values.lastName,
        firstName: values.firstName,
        serviceId: values.serviceId,
        birthDateRaw: values.birthDateRaw,
        gender: values.gender,
        genderSource: values.genderSource,
        genderUncertain: false,
        group: values.group,
        allowException2C: values.allowException2C,
        note: values.note,
        performances: {},
        updatedAt: now,
      };
      await db.participants.add(newP);
      await touchSessionUpdated(activeSessionId);
      showToast(`Přidán účastník ${values.lastName} ${values.firstName}.`);
    }
  };

  const handleDeleteParticipant = async (p: Participant) => {
    if (!activeSessionId) return;
    await db.participants.delete(p.id);
    await touchSessionUpdated(activeSessionId);
    showToast(`${p.lastName} ${p.firstName} odebrán ze seznamu.`, 'info');
  };

  const handleQuickToggleGender = async (p: Participant, nextGender: Gender) => {
    if (!activeSessionId) return;
    await db.participants.update(p.id, {
      gender: nextGender,
      genderSource: 'manual',
      genderUncertain: false,
      updatedAt: new Date().toISOString(),
    });
    await touchSessionUpdated(activeSessionId);
  };

  const handleQuickChangeGroup = async (p: Participant, nextGroup: GroupCode) => {
    if (!activeSessionId) return;
    await db.participants.update(p.id, {
      group: nextGroup,
      updatedAt: new Date().toISOString(),
    });
    await touchSessionUpdated(activeSessionId);
  };

  const handleQuickToggle2C = async (p: Participant, nextAllow2C: boolean) => {
    if (!activeSessionId) return;
    await db.participants.update(p.id, {
      allowException2C: nextAllow2C,
      updatedAt: new Date().toISOString(),
    });
    await touchSessionUpdated(activeSessionId);
  };

  // Attendance actions (Step 2)
  const handleSetAttendance = async (participantId: string, status: AttendanceStatus) => {
    if (!activeSessionId) return;
    await db.participants.update(participantId, {
      attendance: status,
      updatedAt: new Date().toISOString(),
    });
    await touchSessionUpdated(activeSessionId);
  };

  const handleMarkAllPresent = async () => {
    if (!activeSessionId) return;
    const now = new Date().toISOString();
    await db.transaction('rw', db.participants, db.sessions, async () => {
      for (const p of sessionParticipants) {
        if (p.attendance !== 'present') {
          await db.participants.update(p.id, { attendance: 'present', updatedAt: now });
        }
      }
      await db.sessions.update(activeSessionId, { updatedAt: now });
    });
    showToast(
      `Všichni (${sessionParticipants.length}) označeni jako přítomní. Ty, kdo nepřišli, odškrtněte klepnutím na „Přítomen“.`,
    );
  };

  const handleRemoveAbsent = async (includePending: boolean) => {
    if (!activeSessionId) return;
    const toRemove = sessionParticipants.filter((p) =>
      includePending ? p.attendance !== 'present' : p.attendance === 'absent',
    );
    if (toRemove.length === 0) return;

    const now = new Date().toISOString();
    await db.transaction('rw', db.participants, db.sessions, async () => {
      await db.participants.bulkDelete(toRemove.map((p) => p.id));
      const remaining = await db.participants
        .where('sessionId')
        .equals(activeSessionId)
        .sortBy('order');
      for (let i = 0; i < remaining.length; i++) {
        await db.participants.update(remaining[i].id, { order: i + 1, updatedAt: now });
      }
      await db.sessions.update(activeSessionId, { updatedAt: now });
    });
    showToast(
      `Vyřazeno ${toRemove.length} nepřítomných osob. Nyní můžete přiřadit startovní čísla.`,
      'info',
    );
  };

  const handleAutoAssignStartNumbers = async (sortAlphabetically: boolean) => {
    if (!activeSessionId) return;
    const presentList = sessionParticipants.filter((p) => p.attendance === 'present');
    if (presentList.length === 0) return;

    const ordered = sortAlphabetically
      ? [...presentList].sort((a, b) =>
          `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`, 'cs'),
        )
      : [...presentList].sort((a, b) => a.order - b.order);

    const now = new Date().toISOString();
    await db.transaction('rw', db.participants, db.sessions, async () => {
      for (let i = 0; i < ordered.length; i++) {
        await db.participants.update(ordered[i].id, {
          startNumber: i + 1,
          updatedAt: now,
        });
      }
      // Clear start numbers on non-present participants
      for (const p of sessionParticipants) {
        if (p.attendance !== 'present' && p.startNumber !== null) {
          await db.participants.update(p.id, { startNumber: null, updatedAt: now });
        }
      }
      await db.sessions.update(activeSessionId, { updatedAt: now });
    });

    showToast(`Automaticky přiřazena startovní čísla 1 až ${ordered.length}.`);
  };

  const handleUpdateStartNumber = async (participantId: string, nextNumber: number | null) => {
    if (!activeSessionId) return;
    await db.participants.update(participantId, {
      startNumber: nextNumber,
      updatedAt: new Date().toISOString(),
    });
    await touchSessionUpdated(activeSessionId);
  };

  // Field entry performance save
  const handleSavePerformance = async (
    participantId: string,
    disciplineId: DisciplineId,
    perf: Performances[DisciplineId] | undefined,
  ) => {
    if (!activeSessionId) return;
    const current = await db.participants.get(participantId);
    if (!current) return;
    const nextPerformances: Performances = { ...current.performances };
    if (perf === undefined) {
      delete nextPerformances[disciplineId];
    } else {
      (nextPerformances as Record<DisciplineId, Performances[DisciplineId]>)[disciplineId] = perf;
    }
    const now = new Date().toISOString();
    await db.participants.update(participantId, {
      performances: nextPerformances,
      updatedAt: now,
    });
    await touchSessionUpdated(activeSessionId);
  };

  return (
    <div className="min-h-full bg-slate-100 text-slate-900">
      {!activeSession ? (
        <HomeView
          sessions={sessionSummaries}
          settings={settings}
          pwa={pwa}
          onCreateSession={handleCreateSession}
          onOpenSession={(id) => {
            setActiveSessionId(id);
            setActiveTab('import');
          }}
          onDeleteSession={async (id) => {
            await deleteSession(id);
            showToast('Termín byl smazán.', 'info');
          }}
          onRestoreBackupFile={handleRestoreBackup}
          onOpenSettings={() => setSettingsOpen(true)}
          onOpenHelp={() => openHelp()}
          onToast={(t, tone) => showToast(t, tone)}
        />
      ) : (
        <div className="flex min-h-full flex-col">
          <TopBar
            session={activeSession}
            activeTab={activeTab}
            onSelectTab={handleSelectTab}
            onBackHome={() => {
              if (!confirmLeaveRunningStopwatch()) return;
              setActiveSessionId(null);
            }}
            onOpenSettings={() => setSettingsOpen(true)}
            onOpenHelp={() => openHelp()}
            pwa={pwa}
            counts={navCounts}
          />

          <main className="flex-1">
            {activeTab === 'import' && (
              <RosterImportView
                session={activeSession}
                participants={sessionParticipants}
                onUpdateSession={handleUpdateActiveSession}
                onOpenImport={() => setImportOpen(true)}
                onAddManual={() => {
                  setEditingParticipant(null);
                  setWalkInDefaultPresent(false);
                  setEditModalOpen(true);
                }}
                onEditParticipant={(p) => {
                  setEditingParticipant(p);
                  setEditModalOpen(true);
                }}
                onDeleteParticipant={handleDeleteParticipant}
                onQuickToggleGender={handleQuickToggleGender}
                onQuickChangeGroup={handleQuickChangeGroup}
                onGoToAttendance={() => setActiveTab('attendance')}
                onToast={(t, tone) => showToast(t, tone)}
              />
            )}

            {activeTab === 'attendance' && (
              <AttendanceView
                participants={sessionParticipants}
                onSetAttendance={handleSetAttendance}
                onMarkAllPresent={handleMarkAllPresent}
                onRemoveAbsent={handleRemoveAbsent}
                onAutoAssignStartNumbers={handleAutoAssignStartNumbers}
                onUpdateStartNumber={handleUpdateStartNumber}
                onAddWalkIn={() => {
                  setEditingParticipant(null);
                  setWalkInDefaultPresent(true);
                  setEditModalOpen(true);
                }}
                onGoToField={() => setActiveTab('field')}
              />
            )}

            {activeTab === 'field' && (
              <FieldEntryView
                session={activeSession}
                participants={sessionParticipants}
                onChangeDiscipline={(discId) =>
                  handleUpdateActiveSession({ activeDiscipline: discId })
                }
                onSavePerformance={handleSavePerformance}
                onToast={showToast}
                onGoToResults={() => handleSelectTab('results')}
              />
            )}

            {activeTab === 'results' && (
              <ResultsExportView
                session={activeSession}
                participants={sessionParticipants}
                settings={settings}
                onUpdateSession={handleUpdateActiveSession}
                onTogglePrintTotalInHeader={async (enabled) => {
                  await saveSettings({ printTotalInHeader: enabled });
                }}
                onQuickToggleGender={handleQuickToggleGender}
                onQuickToggle2C={handleQuickToggle2C}
                onEditParticipant={(p) => {
                  setEditingParticipant(p);
                  setEditModalOpen(true);
                }}
                onToast={(t, tone) => showToast(t, tone)}
                onOpenSettings={() => setSettingsOpen(true)}
              />
            )}
          </main>
        </div>
      )}

      {/* Modals */}
      <SettingsModal
        open={settingsOpen}
        settings={settings}
        onClose={() => setSettingsOpen(false)}
        onOpenHelp={openHelp}
        onSave={async (patch) => {
          await saveSettings(patch);
          showToast('Výchozí nastavení útvaru a komise uloženo.');
        }}
        activeSessionTitle={activeSession?.title}
        onApplyToActiveSession={
          activeSession
            ? async (patch) => {
                await handleUpdateActiveSession(patch);
              }
            : undefined
        }
      />

      <HelpModal
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        pwa={pwa}
        initialSection={helpSection}
      />

      <ImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onConfirmImport={handleImportConfirm}
      />

      <ParticipantEditModal
        open={editModalOpen}
        participant={editingParticipant}
        sessionAllow2CDefault={activeSession?.allowException2CDefault ?? settings.allowException2CDefault}
        onClose={() => setEditModalOpen(false)}
        onSave={handleSaveParticipantForm}
      />

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}

export default App;
