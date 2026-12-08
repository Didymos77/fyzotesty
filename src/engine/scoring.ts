import rawScoringConfig from '../config/scoring-config.json';
import type {
  DisciplineConfig,
  DisciplineId,
  DisciplineScoreDetail,
  EvaluationResult,
  Gender,
  GroupCode,
  Participant,
  ScoringConfig,
  TestSession,
} from '../types/models';
import { addMonthsEdate, formatCzechDate } from '../utils/format';

export const SCORING_CONFIG: ScoringConfig = rawScoringConfig as ScoringConfig;

export const ACTIVE_DISCIPLINES: DisciplineId[] = ['test_1', 'test_3', 'test_4', 'test_5'];

/**
 * Compute points for a single raw integer performance value according to Annex 2 rules:
 * - Threshold-based (must reach or beat the threshold for the higher tier)
 * - Exact 40 -> 41 step between 15 and 16 points for test_3 & test_4
 * - Unlimited extrapolation above 20 points
 */
export function calculateDisciplinePoints(
  disciplineId: DisciplineId,
  rawIntegerValue: number,
  config: ScoringConfig = SCORING_CONFIG,
): number {
  const disc: DisciplineConfig | undefined = config.disciplines[disciplineId];
  if (!disc) return 0;
  if (!Number.isFinite(rawIntegerValue) || rawIntegerValue < 0) return 0;

  const { thresholds, direction, above20 } = disc;

  if (direction === 'lower_better') {
    // 0 or invalid time check: for shuttle/run, 0 is not a valid positive time -> treat carefully
    if (rawIntegerValue <= 0) return 0;

    // Extrapolation at or better than 20-point threshold
    if (rawIntegerValue <= above20.baseValue) {
      const extraSteps = Math.floor((above20.baseValue - rawIntegerValue) / above20.step);
      return 20 + extraSteps * above20.pointsPerStep;
    }

    // Worse than 1-point threshold
    const minThreshold = thresholds[0];
    if (minThreshold !== null && rawIntegerValue > minThreshold) {
      return 0;
    }

    // Highest index i where rawIntegerValue <= thresholds[i]
    let bestPoints = 0;
    for (let i = 0; i < thresholds.length; i++) {
      const t = thresholds[i];
      if (t !== null && rawIntegerValue <= t) {
        bestPoints = i + 1;
      }
    }
    return bestPoints;
  } else {
    // higher_better (reps)
    if (rawIntegerValue >= above20.baseValue) {
      const extraSteps = Math.floor((rawIntegerValue - above20.baseValue) / above20.step);
      return 20 + extraSteps * above20.pointsPerStep;
    }

    let bestPoints = 0;
    for (let i = 0; i < thresholds.length; i++) {
      const t = thresholds[i];
      if (t !== null && rawIntegerValue >= t) {
        bestPoints = i + 1;
      }
    }
    return bestPoints;
  }
}

export function formatShuttleTenths(tenthsSec: number): string {
  const whole = Math.floor(tenthsSec / 10);
  const tenths = tenthsSec % 10;
  return `${whole},${tenths}`;
}

/**
 * Convert wall-clock elapsed milliseconds to shuttle `tenthsSec` (ZPPP tables: one decimal place).
 * e.g. 10 849 ms → 108 (10,8 s); 10 850 ms → 109 (10,9 s).
 */
export function elapsedMsToShuttleTenths(elapsedMs: number): number {
  if (!Number.isFinite(elapsedMs) || elapsedMs <= 0) return 0;
  return Math.round(elapsedMs / 100);
}

export function formatRunSeconds(totalSec: number): string {
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatPerformanceValue(
  disciplineId: DisciplineId,
  participant: Participant,
): string {
  const perf = participant.performances[disciplineId];
  if (!perf) return '';
  if (perf.status === 'dns_dnf') return 'DNS/DNF';

  if (disciplineId === 'test_1' && 'tenthsSec' in perf) {
    return formatShuttleTenths(perf.tenthsSec);
  }
  if ((disciplineId === 'test_3' || disciplineId === 'test_4') && 'reps' in perf) {
    return String(perf.reps);
  }
  if (disciplineId === 'test_5' && 'totalSec' in perf) {
    return formatRunSeconds(perf.totalSec);
  }
  return '';
}

export function getRawIntegerValue(
  disciplineId: DisciplineId,
  participant: Participant,
): number | null {
  const perf = participant.performances[disciplineId];
  if (!perf || perf.status === 'dns_dnf') return null;

  if (disciplineId === 'test_1' && 'tenthsSec' in perf) return perf.tenthsSec;
  if ((disciplineId === 'test_3' || disciplineId === 'test_4') && 'reps' in perf) return perf.reps;
  if (disciplineId === 'test_5' && 'totalSec' in perf) return perf.totalSec;
  return null;
}

export function isDisciplineRequiredForGroup(
  disciplineId: DisciplineId,
  group: GroupCode,
  config: ScoringConfig = SCORING_CONFIG,
): boolean {
  return config.groups[group].requiredTests.includes(disciplineId);
}

export function formatGenderVerdict(
  passed: boolean,
  gender: Gender,
): 'Splnil' | 'Splnila' | 'Nesplnil' | 'Nesplnila' {
  if (passed) {
    return gender === 'F' ? 'Splnila' : 'Splnil';
  }
  return gender === 'F' ? 'Nesplnila' : 'Nesplnil';
}

/**
 * Pure single-source-of-truth evaluation function.
 *
 * Confirmed rules:
 * - Group 2: required [1,3,4,5], minPerTest = 4, minTotal = 36 -> certificateGroup = '2'
 * - Exception 2C (when participant.group === '2' and effectiveAllow2C === true):
 *     if standard group 2 fails, but total >= 25 (from tests 1,3,4,5, no per-test min) ->
 *     passed = true, passedVia2C = true, certificateGroup = '2C'
 * - Direct group 2C: required [1,3,4,5], minPerTest = null, minTotal = 25 -> certificateGroup = '2C'
 * - Group 3: required [1,4,5] (test_3 NEVER counted!), minPerTest = 1, minTotal = 18 -> certificateGroup = '3'
 * - Group 4: required [1,4,5] (test_3 NEVER counted!), minPerTest = null, minTotal = 9 -> certificateGroup = '4'
 * - Validity: testDate + 18 months ONLY when passed; EMPTY string when failed or incomplete.
 */
export function evaluateParticipant(
  participant: Participant,
  session: Pick<TestSession, 'testDate' | 'allowException2CDefault'>,
  config: ScoringConfig = SCORING_CONFIG,
): EvaluationResult {
  const groupCfg = config.groups[participant.group];
  const requiredTests = groupCfg.requiredTests;
  const effectiveAllow2C =
    participant.group === '2'
      ? (participant.allowException2C ?? session.allowException2CDefault)
      : participant.group === '2C';

  const missingTests: DisciplineId[] = [];
  const belowMinTests: DisciplineId[] = [];
  let totalPoints = 0;

  const disciplines = {} as Record<DisciplineId, DisciplineScoreDetail>;

  for (const discId of ACTIVE_DISCIPLINES) {
    const required = requiredTests.includes(discId);
    const perf = participant.performances[discId];

    if (!perf) {
      if (required) {
        missingTests.push(discId);
      }
      disciplines[discId] = {
        disciplineId: discId,
        required,
        recorded: false,
        status: 'missing',
        points: null,
        meetsMinPerTest: true,
        formattedPerformance: '',
      };
      continue;
    }

    const pts =
      perf.status === 'dns_dnf'
        ? 0
        : calculateDisciplinePoints(discId, getRawIntegerValue(discId, participant) ?? 0, config);

    const meetsMin =
      !required || groupCfg.minPerTest === null || pts >= groupCfg.minPerTest;

    if (required) {
      totalPoints += pts;
      if (!meetsMin) {
        belowMinTests.push(discId);
      }
    }

    disciplines[discId] = {
      disciplineId: discId,
      required,
      recorded: true,
      status: perf.status,
      points: pts,
      meetsMinPerTest: meetsMin,
      formattedPerformance: formatPerformanceValue(discId, participant),
    };
  }

  if (missingTests.length > 0) {
    return {
      status: 'incomplete',
      passed: false,
      passedVia2C: false,
      effectiveAllow2C,
      certificateGroup: participant.group,
      verdictLabel: 'Rozpracováno',
      certificateVerdict: null,
      totalPoints,
      missingTests,
      belowMinTests,
      disciplines,
      validityDateFormatted: '',
      validityDateIso: null,
      reason: `Chybí: ${missingTests.map((id) => config.disciplines[id].shortLabel).join(', ')}`,
    };
  }

  const meetsStandardGroup =
    belowMinTests.length === 0 && totalPoints >= groupCfg.minTotal;

  let passed = meetsStandardGroup;
  let passedVia2C = false;
  let certificateGroup: GroupCode = participant.group;
  let reason = '';

  if (meetsStandardGroup) {
    certificateGroup = participant.group;
    reason =
      participant.group === '2C'
        ? `Splněna podskupina 2C (${totalPoints} ≥ 25 b.)`
        : `Splněno (${totalPoints} b.)`;
  } else if (participant.group === '2' && effectiveAllow2C && totalPoints >= config.groups['2C'].minTotal) {
    passed = true;
    passedVia2C = true;
    certificateGroup = '2C';
    const failParts: string[] = [];
    if (totalPoints < groupCfg.minTotal) {
      failParts.push(`součet ${totalPoints} < ${groupCfg.minTotal}`);
    }
    if (belowMinTests.length > 0) {
      failParts.push(
        `pod 4 b.: ${belowMinTests.map((id) => config.disciplines[id].shortLabel).join(', ')}`,
      );
    }
    reason = `Splněno na výjimku 2C (${totalPoints} ≥ 25 b.; pro sk. 2: ${failParts.join('; ')})`;
  } else {
    passed = false;
    certificateGroup = participant.group;
    const failParts: string[] = [];
    if (totalPoints < groupCfg.minTotal) {
      failParts.push(`součet ${totalPoints} < ${groupCfg.minTotal} b.`);
    }
    if (belowMinTests.length > 0 && groupCfg.minPerTest !== null) {
      failParts.push(
        `< ${groupCfg.minPerTest} b. v: ${belowMinTests
          .map((id) => `${config.disciplines[id].shortLabel} (${disciplines[id].points ?? 0} b.)`)
          .join(', ')}`,
      );
    }
    reason = failParts.join('; ');
  }

  const verdict = formatGenderVerdict(passed, participant.gender);

  // Confirmed rule: Validity is EMPTY for Nesplnil/Nesplnila; +18 months ONLY when passed.
  let validityDateIso: string | null = null;
  let validityDateFormatted = '';
  if (passed && session.testDate) {
    validityDateIso = addMonthsEdate(session.testDate, config.validityMonthsApplicant);
    validityDateFormatted = validityDateIso ? formatCzechDate(validityDateIso) : '';
  }

  return {
    status: passed ? 'passed' : 'failed',
    passed,
    passedVia2C,
    effectiveAllow2C,
    certificateGroup,
    verdictLabel: verdict,
    certificateVerdict: verdict,
    totalPoints,
    missingTests,
    belowMinTests,
    disciplines,
    validityDateFormatted,
    validityDateIso,
    reason,
  };
}

/**
 * Parse user input string for shuttle run (tenths of a second).
 * Accepts: "10,8", "10.8", "108" (3 digits -> 10.8s), "94" (2 digits -> 9.4s), "11" (if explicit decimal or <=25 -> 11.0s).
 * Note: For keypad digit entry, raw digits "108" = 10,8 s; "94" = 9,4 s; "160" = 16,0 s.
 */
export function parseShuttleInput(input: string): number | null {
  const cleaned = input.trim().replace(/\s+/g, '').replace(',', '.');
  if (!cleaned) return null;

  if (cleaned.includes('.')) {
    const match = cleaned.match(/^(\d{1,2})\.(\d)$/);
    if (!match) return null;
    const secs = parseInt(match[1], 10);
    const tenths = parseInt(match[2], 10);
    const total = secs * 10 + tenths;
    return total > 0 && total <= 600 ? total : null;
  }

  if (!/^\d{1,3}$/.test(cleaned)) return null;
  const num = parseInt(cleaned, 10);
  if (num <= 0) return null;

  // 3 digits (e.g., 108 -> 10.8s, 160 -> 16.0s) or 2 digits >= 50 (e.g., 94 -> 9.4s, 88 -> 8.8s)
  if (cleaned.length === 3 || num >= 50) {
    return num <= 600 ? num : null;
  }
  // 1-2 digits < 50 (e.g., "11" -> 11.0s = 110 tenths, "9" -> 9.0s = 90 tenths)
  return num * 10;
}

/**
 * Parse 1000m run time input ("3:59", "03:59", or compact digits "359" -> 3:59, "1005" -> 10:05).
 */
export function parseRunInput(input: string): number | null {
  const cleaned = input.trim().replace(/\s+/g, '');
  if (!cleaned) return null;

  if (cleaned.includes(':')) {
    const match = cleaned.match(/^(\d{1,2}):(\d{2})$/);
    if (!match) return null;
    const mins = parseInt(match[1], 10);
    const secs = parseInt(match[2], 10);
    if (secs >= 60) return null;
    const total = mins * 60 + secs;
    return total > 0 ? total : null;
  }

  // Compact digit entry from keypad: 3 digits "359" -> 3:59, 4 digits "1005" -> 10:05
  if (/^\d{3,4}$/.test(cleaned)) {
    const secs = parseInt(cleaned.slice(-2), 10);
    const mins = parseInt(cleaned.slice(0, -2), 10);
    if (secs >= 60) return null;
    const total = mins * 60 + secs;
    return total > 0 ? total : null;
  }

  return null;
}

/**
 * Parse legacy Excel M.SS number (e.g. 3.59 -> 239s, 4.1 -> 250s, 5 -> 300s).
 */
export function parseLegacyRunMss(value: number | string): number | null {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed.includes(':')) return parseRunInput(trimmed);
    const num = Number(trimmed.replace(',', '.'));
    if (!Number.isFinite(num) || num <= 0) return null;
    return parseLegacyRunMss(num);
  }
  if (!Number.isFinite(value) || value <= 0) return null;

  // Format to exactly 2 decimal places so 4.1 -> "4.10" (4 min 10 s) and 5 -> "5.00" (5 min 00 s)
  const fixed = value.toFixed(2);
  const [mStr, sStr] = fixed.split('.');
  const mins = parseInt(mStr, 10);
  const secs = parseInt(sStr, 10);
  if (secs >= 60) return null;
  return mins * 60 + secs;
}

/**
 * Parse integer repetition count (0..999).
 */
export function parseRepsInput(input: string): number | null {
  const cleaned = input.trim();
  if (!/^\d{1,3}$/.test(cleaned)) return null;
  const val = parseInt(cleaned, 10);
  return val >= 0 && val <= 999 ? val : null;
}
