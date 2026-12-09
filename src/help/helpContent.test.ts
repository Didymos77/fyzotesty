import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { HELP_SECTIONS, filterHelpSections, stripHelpMarkup } from './helpContent';

const navod = readFileSync(resolve(__dirname, '../../NÁVOD.md'), 'utf-8');

function allText(): string {
  return HELP_SECTIONS.flatMap((s) => [
    s.title,
    s.summary,
    ...s.keywords,
    ...s.blocks.flatMap((b) => [b.heading ?? '', b.note ?? '', ...(b.steps ?? []), ...(b.bullets ?? [])]),
  ]).join('\n');
}

describe('in-app help content', () => {
  it('has unique section ids and non-empty sections', () => {
    const ids = HELP_SECTIONS.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const s of HELP_SECTIONS) {
      expect(s.blocks.length).toBeGreaterThan(0);
    }
  });

  it('covers the whole workflow', () => {
    const text = stripHelpMarkup(allText()).toLowerCase();
    for (const term of [
      'xlsx',
      'označit všechny přítomné',
      'podle abecedy',
      'čl. běh',
      'kliky',
      'cmt',
      'pípne',
      'hromadné stopky',
      'poslední kolo',
      'rozběh',
      '1–10',
      '11–20',
      'jen bez času',
      'osvědčení pdf',
      'export základ',
      'náhled osvědčení',
      'náhled tiskové a4 pdf',
      'odeslat e-mailem',
      'šablona osvědčení',
      'aktualizovat',
      'přidat na plochu',
      'offline',
      'gmail',
    ]) {
      expect(text, term).toContain(term);
    }
  });

  it('contains no email addresses or secrets', () => {
    expect(allText()).not.toMatch(/[\w.+-]+@[\w-]+\.[a-z]{2,}/i);
    expect(allText()).not.toMatch(/apps\.googleusercontent\.com/i);
  });

  it('is mirrored in NÁVOD.md', () => {
    const block = navod.split('<!-- help-sections:start')[1]?.split('<!-- help-sections:end -->')[0] ?? '';
    for (const s of HELP_SECTIONS) {
      expect(block, s.title).toContain(`- ${s.title} –`);
    }
  });

  it('searches without diacritics', () => {
    expect(filterHelpSections('stopky').map((s) => s.id)).toContain('run');
    expect(filterHelpSections('sablona osvedceni').map((s) => s.id)).toContain('certificate');
    expect(filterHelpSections('e-mail prilohy').map((s) => s.id)).toContain('email');
    expect(filterHelpSections('xyzzy')).toHaveLength(0);
    expect(filterHelpSections('')).toHaveLength(HELP_SECTIONS.length);
  });
});
