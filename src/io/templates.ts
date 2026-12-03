import * as XLSX from 'xlsx';

/**
 * Columns for HR (personální oddělení) import table:
 * hodnost, titul, příjmení, jméno, OEC, datum narození, skupina
 */
export const HR_TEMPLATE_HEADERS = [
  'hodnost',
  'titul',
  'příjmení',
  'jméno',
  'OEC',
  'datum narození',
  'skupina',
];

export const HR_SAMPLE_ROWS: string[][] = [
  ['', 'Mgr.', 'Novák', 'Jan', '', '1.1.2000', '2'],
  ['', '', 'Svobodová', 'Tereza', '', '2.2.2001', '2'],
  ['', 'Bc.', 'Dvořák', 'Adam', '', '3.3.2002', '2'],
  ['', '', 'Černá', 'Karolína', '', '4.4.1999', '3'],
  ['', '', 'Procházka', 'Martin', '', '5.5.1995', '4'],
];

const INSTRUCTIONS_ROWS: string[][] = [
  ['NÁVOD PRO PERSONÁLNÍ ODDĚLENÍ – TABULKA ÚČASTNÍKŮ FYZICKÝCH TESTŮ'],
  [''],
  ['Sloupec', 'Význam', 'Povinné u uchazečů', 'Příklad'],
  ['hodnost', 'Hodnostní označení (u uchazečů nechte prázdné)', 'Ne', 'prap. (jen policisté)'],
  ['titul', 'Akademický titul před jménem', 'Ne', 'Mgr., Bc., Ing.'],
  ['příjmení', 'Příjmení osoby', 'Ano', 'Novák / Svobodová'],
  ['jméno', 'Křestní jméno osoby', 'Ano', 'Jan / Tereza'],
  ['OEC', 'Číslo služebního průkazu (u uchazečů nechte prázdné)', 'Ne', '123456 (jen policisté)'],
  ['datum narození', 'Datum narození v textovém tvaru DD.MM.RRRR (tiskne se na osvědčení)', 'Ano', '1.1.2000'],
  ['skupina', 'Skupina fyzické způsobilosti: 2, 3, 4 nebo 2C', 'Ano', '2'],
  [''],
  ['Upozornění:'],
  ['- U uchazečů o přijetí stačí typicky vyplnit jen: titul, příjmení, jméno, datum narození, skupina.'],
  ['- Neměňte názvy sloupců na prvním řádku listu "Seznam".'],
  ['- Soubor uložte jako .xlsx nebo .csv a odešlete před termínem zkoušek.'],
];

function buildHrWorkbook(withSampleRows: boolean): Uint8Array {
  const wb = XLSX.utils.book_new();
  const data: string[][] = withSampleRows
    ? [HR_TEMPLATE_HEADERS, ...HR_SAMPLE_ROWS]
    : [HR_TEMPLATE_HEADERS];

  const ws = XLSX.utils.aoa_to_sheet(data);
  ws['!cols'] = [
    { wch: 12 }, // hodnost
    { wch: 10 }, // titul
    { wch: 20 }, // příjmení
    { wch: 18 }, // jméno
    { wch: 14 }, // OEC
    { wch: 18 }, // datum narození
    { wch: 10 }, // skupina
  ];

  // Ensure birthDate column cells are stored as text so Excel won't reformat dates unexpectedly
  const maxRow = withSampleRows ? HR_SAMPLE_ROWS.length + 1 : 30;
  for (let r = 2; r <= maxRow; r++) {
    const addr = `F${r}`;
    if (ws[addr]) {
      ws[addr].t = 's';
      ws[addr].z = '@';
    }
  }

  XLSX.utils.book_append_sheet(wb, ws, 'Seznam');

  const wsHelp = XLSX.utils.aoa_to_sheet(INSTRUCTIONS_ROWS);
  wsHelp['!cols'] = [{ wch: 18 }, { wch: 56 }, { wch: 20 }, { wch: 24 }];
  XLSX.utils.book_append_sheet(wb, wsHelp, 'Návod');

  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  return new Uint8Array(out);
}

function escapeCsvCell(val: string): string {
  if (val.includes(';') || val.includes('"') || val.includes('\n')) {
    return `"${val.replace(/"/g, '""')}"`;
  }
  return val;
}

function buildHrCsv(withSampleRows: boolean): Uint8Array {
  const rows = withSampleRows ? [HR_TEMPLATE_HEADERS, ...HR_SAMPLE_ROWS] : [HR_TEMPLATE_HEADERS];
  const csvBody = rows.map((row) => row.map(escapeCsvCell).join(';')).join('\r\n') + '\r\n';
  // UTF-8 BOM so Czech Excel opens diacritics cleanly on double-click
  return new TextEncoder().encode('\uFEFF' + csvBody);
}

export function generateEmptyHrTemplateXlsx(): Uint8Array {
  return buildHrWorkbook(false);
}

export function generateSampleHrTemplateXlsx(): Uint8Array {
  return buildHrWorkbook(true);
}

export function generateEmptyHrTemplateCsv(): Uint8Array {
  return buildHrCsv(false);
}

export function generateSampleHrTemplateCsv(): Uint8Array {
  return buildHrCsv(true);
}
