import { describe, expect, it } from 'vitest';
import { detectGender } from './gender';
import {
  calculateDisciplinePoints,
  elapsedMsToShuttleTenths,
  evaluateParticipant,
  formatShuttleTenths,
  parseLegacyRunMss,
  parseRunInput,
  parseShuttleInput,
} from './scoring';
import type { Participant, TestSession } from '../types/models';
import { addMonthsEdate } from '../utils/format';

const baseSession: Pick<TestSession, 'testDate' | 'allowException2CDefault'> = {
  testDate: '2026-12-01',
  allowException2CDefault: false,
};

function makeParticipant(overrides: Partial<Participant> = {}): Participant {
  return {
    id: 'p1',
    sessionId: 's1',
    order: 1,
    startNumber: 1,
    attendance: 'present',
    rank: '',
    titleBefore: '',
    lastName: 'Novák',
    firstName: 'Jan',
    serviceId: '',
    birthDateRaw: '1.1.2000',
    gender: 'M',
    genderSource: 'auto',
    group: '2',
    note: '',
    performances: {},
    updatedAt: '2026-12-01T08:00:00.000Z',
    ...overrides,
  };
}

describe('calculateDisciplinePoints (Annex 2 integer thresholds & extrapolation)', () => {
  it('scores test_1 (shuttle run 4x10m) with thresholds and >20 extrapolation', () => {
    expect(calculateDisciplinePoints('test_1', 161)).toBe(0);
    expect(calculateDisciplinePoints('test_1', 160)).toBe(1);
    expect(calculateDisciplinePoints('test_1', 108)).toBe(14);
    expect(calculateDisciplinePoints('test_1', 107)).toBe(14); // between 10.8 and 10.5 -> 14 pts
    expect(calculateDisciplinePoints('test_1', 106)).toBe(14);
    expect(calculateDisciplinePoints('test_1', 105)).toBe(15);
    expect(calculateDisciplinePoints('test_1', 104)).toBe(15);
    expect(calculateDisciplinePoints('test_1', 103)).toBe(16);
    expect(calculateDisciplinePoints('test_1', 94)).toBe(20);
    expect(calculateDisciplinePoints('test_1', 93)).toBe(20);
    expect(calculateDisciplinePoints('test_1', 92)).toBe(21);
    expect(calculateDisciplinePoints('test_1', 90)).toBe(22);
    expect(calculateDisciplinePoints('test_1', 88)).toBe(23);
    expect(calculateDisciplinePoints('test_1', 74)).toBe(30); // Fixes Excel bug where <=7.4 returned 0
  });

  it('scores test_3 & test_4 (push-ups & CMT) with exact 40->41 jump and >20 extrapolation', () => {
    for (const disc of ['test_3', 'test_4'] as const) {
      expect(calculateDisciplinePoints(disc, 0)).toBe(0);
      expect(calculateDisciplinePoints(disc, 11)).toBe(0);
      expect(calculateDisciplinePoints(disc, 12)).toBe(1);
      expect(calculateDisciplinePoints(disc, 13)).toBe(1);
      expect(calculateDisciplinePoints(disc, 14)).toBe(2);
      expect(calculateDisciplinePoints(disc, 18)).toBe(4);
      expect(calculateDisciplinePoints(disc, 19)).toBe(4);
      expect(calculateDisciplinePoints(disc, 20)).toBe(5);
      expect(calculateDisciplinePoints(disc, 39)).toBe(14);
      expect(calculateDisciplinePoints(disc, 40)).toBe(15);
      expect(calculateDisciplinePoints(disc, 41)).toBe(16); // Exact +1 jump
      expect(calculateDisciplinePoints(disc, 42)).toBe(16);
      expect(calculateDisciplinePoints(disc, 43)).toBe(17);
      expect(calculateDisciplinePoints(disc, 49)).toBe(20);
      expect(calculateDisciplinePoints(disc, 50)).toBe(20);
      expect(calculateDisciplinePoints(disc, 51)).toBe(21);
      expect(calculateDisciplinePoints(disc, 53)).toBe(22);
      expect(calculateDisciplinePoints(disc, 57)).toBe(24); // Fixes Excel sentinel 99 bug
      expect(calculateDisciplinePoints(disc, 61)).toBe(26);
    }
  });

  it('scores test_5 (1000m run) with thresholds and >20 extrapolation', () => {
    expect(calculateDisciplinePoints('test_5', 361)).toBe(0);
    expect(calculateDisciplinePoints('test_5', 360)).toBe(1); // 6:00
    expect(calculateDisciplinePoints('test_5', 318)).toBe(3); // 5:18 (ukázka)
    expect(calculateDisciplinePoints('test_5', 315)).toBe(4); // 5:15
    expect(calculateDisciplinePoints('test_5', 300)).toBe(5); // 5:00
    expect(calculateDisciplinePoints('test_5', 239)).toBe(11); // 3:59 -> 11 pts
    expect(calculateDisciplinePoints('test_5', 230)).toBe(12); // 3:50
    expect(calculateDisciplinePoints('test_5', 170)).toBe(20); // 2:50 (Fixes Excel 0-point bug!)
    expect(calculateDisciplinePoints('test_5', 166)).toBe(20);
    expect(calculateDisciplinePoints('test_5', 165)).toBe(21); // 2:45
    expect(calculateDisciplinePoints('test_5', 160)).toBe(22); // 2:40
  });
});

describe('evaluateParticipant (confirmed print & evaluation rules)', () => {
  it('validates fictional case: group 2 total 39 >= 36, but run = 3 pts (< 4) -> Nesplnila, empty validity', () => {
    const novakova = makeParticipant({
      lastName: 'Nováková',
      firstName: 'Marie',
      gender: 'F',
      group: '2',
      performances: {
        test_1: { tenthsSec: 110, status: 'ok' }, // 13
        test_3: { reps: 25, status: 'ok' }, // 7
        test_4: { reps: 42, status: 'ok' }, // 16
        test_5: { totalSec: 318, status: 'ok' }, // 5:18 -> 3
      },
    });

    const evNo2C = evaluateParticipant(novakova, { testDate: '2026-12-01', allowException2CDefault: false });
    expect(evNo2C.totalPoints).toBe(39);
    expect(evNo2C.status).toBe('failed');
    expect(evNo2C.verdictLabel).toBe('Nesplnila');
    expect(evNo2C.certificateGroup).toBe('2');
    expect(evNo2C.validityDateFormatted).toBe(''); // Confirmed: EMPTY when Nesplnil/Nesplnila

    // With 2C exception enabled -> passes via 2C and certificate group becomes '2C'
    const evWith2C = evaluateParticipant(novakova, { testDate: '2026-12-01', allowException2CDefault: true });
    expect(evWith2C.status).toBe('passed');
    expect(evWith2C.passedVia2C).toBe(true);
    expect(evWith2C.verdictLabel).toBe('Splnila');
    expect(evWith2C.certificateGroup).toBe('2C');
    expect(evWith2C.validityDateFormatted).toBe('1. 6. 2028');
  });

  it('keeps certificateGroup = "2" when group 2 passes standard criteria even if 2C exception is enabled', () => {
    const vzorovy = makeParticipant({
      lastName: 'Vzorový',
      firstName: 'Jan',
      gender: 'M',
      group: '2',
      performances: {
        test_1: { tenthsSec: 108, status: 'ok' }, // 14
        test_3: { reps: 33, status: 'ok' }, // 11
        test_4: { reps: 38, status: 'ok' }, // 14
        test_5: { totalSec: 239, status: 'ok' }, // 3:59 -> 11
      },
    });
    const ev = evaluateParticipant(vzorovy, { testDate: '2026-12-01', allowException2CDefault: true });
    expect(ev.totalPoints).toBe(50);
    expect(ev.status).toBe('passed');
    expect(ev.passedVia2C).toBe(false);
    expect(ev.certificateGroup).toBe('2');
    expect(ev.verdictLabel).toBe('Splnil');
    expect(ev.validityDateFormatted).toBe('1. 6. 2028');
  });

  it('never includes test_3 (push-ups) in total for groups 3 and 4 (fictional case)', () => {
    const dvorak = makeParticipant({
      lastName: 'Dvořák',
      firstName: 'Petr',
      gender: 'M',
      group: '3',
      performances: {
        test_1: { tenthsSec: 114, status: 'ok' }, // 11
        test_3: { reps: 42, status: 'ok' }, // 16 (must be IGNORED for group 3!)
        test_4: { reps: 38, status: 'ok' }, // 14
        test_5: { totalSec: 251, status: 'ok' }, // 4:11 -> 9
      },
    });
    const ev = evaluateParticipant(dvorak, baseSession);
    expect(ev.totalPoints).toBe(34); // 11 + 14 + 9 = 34 (NOT 50 as in buggy Excel!)
    expect(ev.disciplines.test_3.required).toBe(false);
    expect(ev.status).toBe('passed');
    expect(ev.certificateGroup).toBe('3');
    expect(ev.verdictLabel).toBe('Splnil');
    expect(ev.validityDateFormatted).toBe('1. 6. 2028');
  });

  it('enforces min 1 pt per test for group 3 and allows 0 pts in one test for group 4', () => {
    const p3 = makeParticipant({
      group: '3',
      performances: {
        test_1: { tenthsSec: 165, status: 'ok' }, // 0 pts (< 1)
        test_4: { reps: 38, status: 'ok' }, // 14
        test_5: { totalSec: 240, status: 'ok' }, // 11
      },
    });
    const ev3 = evaluateParticipant(p3, baseSession);
    expect(ev3.totalPoints).toBe(25);
    expect(ev3.status).toBe('failed');
    expect(ev3.validityDateFormatted).toBe('');

    const p4 = makeParticipant({
      group: '4',
      performances: {
        test_1: { tenthsSec: 165, status: 'ok' }, // 0 pts (allowed in group 4)
        test_4: { reps: 20, status: 'ok' }, // 5
        test_5: { totalSec: 300, status: 'ok' }, // 5
      },
    });
    const ev4 = evaluateParticipant(p4, baseSession);
    expect(ev4.totalPoints).toBe(10);
    expect(ev4.status).toBe('passed');
    expect(ev4.certificateGroup).toBe('4');
  });

  it('handles DNS/DNF as 0 points and incomplete tests properly', () => {
    const p = makeParticipant({
      group: '2',
      performances: {
        test_1: { tenthsSec: 108, status: 'ok' },
        test_3: { reps: 0, status: 'dns_dnf' },
      },
    });
    const ev = evaluateParticipant(p, baseSession);
    expect(ev.status).toBe('incomplete');
    expect(ev.verdictLabel).toBe('Rozpracováno');
    expect(ev.validityDateFormatted).toBe('');
    expect(ev.disciplines.test_3.points).toBe(0);
  });
});

describe('input parsers, EDATE validity, and Czech gender detection', () => {
  it('parses shuttle, run M:SS, and legacy Excel M.SS', () => {
    expect(parseShuttleInput('10,8')).toBe(108);
    expect(parseShuttleInput('10.8')).toBe(108);
    expect(parseShuttleInput('108')).toBe(108);
    expect(parseShuttleInput('94')).toBe(94);
    expect(parseShuttleInput('11')).toBe(110);

    expect(parseRunInput('3:59')).toBe(239);
    expect(parseRunInput('359')).toBe(239);
    expect(parseRunInput('4:60')).toBeNull();

    expect(parseLegacyRunMss(3.59)).toBe(239);
    expect(parseLegacyRunMss(4.1)).toBe(250);
    expect(parseLegacyRunMss(5)).toBe(300);
    expect(parseLegacyRunMss(4.08)).toBe(248);
  });

  it('rounds stopwatch ms to shuttle tenthsSec (one decimal / ZPPP)', () => {
    expect(elapsedMsToShuttleTenths(0)).toBe(0);
    expect(elapsedMsToShuttleTenths(-5)).toBe(0);
    expect(elapsedMsToShuttleTenths(Number.NaN)).toBe(0);
    expect(elapsedMsToShuttleTenths(10_800)).toBe(108);
    expect(elapsedMsToShuttleTenths(10_849)).toBe(108);
    expect(elapsedMsToShuttleTenths(10_850)).toBe(109);
    expect(elapsedMsToShuttleTenths(9_400)).toBe(94);
    expect(elapsedMsToShuttleTenths(50)).toBe(1); // 0,05 s → 0,1 s
    expect(formatShuttleTenths(elapsedMsToShuttleTenths(10_800))).toBe('10,8');
  });

  it('computes +18 months EDATE clamping end-of-month correctly', () => {
    expect(addMonthsEdate('2026-12-01', 18)).toBe('2028-06-01');
    expect(addMonthsEdate('2026-08-31', 18)).toBe('2028-02-29'); // 2028 is leap year
    expect(addMonthsEdate('2025-08-31', 18)).toBe('2027-02-28'); // 2027 is non-leap
  });

  it('detects Czech gender from fictional example names', () => {
    expect(detectGender('Jan', 'Novák')).toEqual({ gender: 'M', uncertain: false });
    expect(detectGender('Eva', 'Svobodová')).toEqual({ gender: 'F', uncertain: false });
    expect(detectGender('Marie', 'Dvořáková')).toEqual({ gender: 'F', uncertain: false });
    expect(detectGender('Petr', 'Černý')).toEqual({ gender: 'M', uncertain: false });
    expect(detectGender('Xyz', 'Abc').uncertain).toBe(true);
  });
});
