import czechNames from '../config/czech-names.json';
import type { Gender } from '../types/models';

const femaleSet = new Set(czechNames.female.map(normalizeWord));
const maleSet = new Set(czechNames.male.map(normalizeWord));

export function normalizeWord(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z]/g, '');
}

export interface GenderDetectionResult {
  gender: Gender;
  uncertain: boolean;
}

/**
 * Offline Czech gender heuristic from surname and first name.
 * 1) Surname ending in -ová or -á -> 'F' (high confidence, excluding rare male -á exceptions)
 * 2) First name lookup in bundled Czech name list (~600 names)
 * 3) Fallback -> 'M' with uncertain = true so UI flags "Zkontrolovat rod (M/Ž)"
 */
export function detectGender(firstName: string, lastName: string): GenderDetectionResult {
  const rawLast = lastName.trim().toLowerCase();
  const normLast = normalizeWord(lastName);
  const firstToken = firstName.trim().split(/[\s-]+/)[0] ?? '';
  const normFirst = normalizeWord(firstToken);

  // Check explicit first name dictionary first when it strongly contradicts surname or resolves unisex surnames
  const isKnownFemale = normFirst.length > 0 && femaleSet.has(normFirst);
  const isKnownMale = normFirst.length > 0 && maleSet.has(normFirst);

  // Strong Czech female surname endings: -ová, -ská, -cká, -ná, -ká, -á (accented á!)
  if (rawLast.endsWith('ová') || rawLast.endsWith('ova')) {
    return { gender: 'F', uncertain: false };
  }
  if (rawLast.endsWith('á')) {
    // Czech masculine adjectives rarely end in -á (e.g. Nový/Nová -> Nová is always female)
    if (isKnownMale && !isKnownFemale) {
      return { gender: 'M', uncertain: true };
    }
    return { gender: 'F', uncertain: false };
  }

  if (isKnownFemale && !isKnownMale) {
    return { gender: 'F', uncertain: false };
  }
  if (isKnownMale && !isKnownFemale) {
    return { gender: 'M', uncertain: false };
  }

  // Secondary heuristic: Czech female names frequently end in -a (unless in male list like Honza, Jirka, Míra)
  if (normFirst.length >= 3 && normFirst.endsWith('a') && !isKnownMale) {
    return { gender: 'F', uncertain: true };
  }

  // Known masculine surname patterns (e.g., -ský, -cký, -ný, -ík, -ek, -ář)
  if (
    rawLast.endsWith('ský') ||
    rawLast.endsWith('cký') ||
    rawLast.endsWith('ný') ||
    rawLast.endsWith('ý') ||
    (normLast.length >= 4 && (normLast.endsWith('ek') || normLast.endsWith('ik')))
  ) {
    return { gender: 'M', uncertain: !isKnownMale };
  }

  return { gender: 'M', uncertain: true };
}
