/**
 * Obsah vestavěné nápovědy (česky). Zdroj pravdy pro okno Nápověda v aplikaci;
 * stručný přehled sekcí je zrcadlen v NÁVOD.md (kapitola „Nápověda v aplikaci“)
 * a test `helpContent.test.ts` hlídá, že oba dokumenty drží pohromadě.
 *
 * Text: `**tučně**` se vykreslí jako <strong>. Žádné osobní údaje, adresy ani tajné klíče.
 */

export interface HelpBlock {
  heading?: string;
  /** Číslované kroky. */
  steps?: string[];
  /** Odrážky. */
  bullets?: string[];
  /** Zvýrazněná poznámka / tip. */
  note?: string;
}

export type HelpSectionId =
  | 'start'
  | 'install'
  | 'offline'
  | 'update'
  | 'import'
  | 'attendance'
  | 'field'
  | 'run'
  | 'results'
  | 'certificate'
  | 'email'
  | 'gmail'
  | 'backup';

export interface HelpSection {
  id: HelpSectionId;
  title: string;
  summary: string;
  /** Další slova pro vyhledávání (bez diakritiky se hledá také). */
  keywords: string[];
  blocks: HelpBlock[];
}

export const HELP_SECTIONS: HelpSection[] = [
  {
    id: 'start',
    title: 'Rychlý start',
    summary: 'Celý postup prověrek ve čtyřech krocích.',
    keywords: ['postup', 'přehled', 'workflow', 'kroky', 'termín'],
    blocks: [
      {
        steps: [
          '**Seznam & Import** – vytvořte termín a nahrajte seznam osob (`.xlsx`, `.csv` nebo vložení ze schránky).',
          '**Prezence & Čísla** – ověřte přítomné podle dokladu a přidělte startovní čísla.',
          '**Terén** – zadávejte výkony: čl. běh 4×10 m, kliky, CMT, běh 1 km.',
          '**Výsledky & Export** – zkontrolujte body, vytvořte osvědčení PDF, tabulky a případně je pošlete e-mailem.',
        ],
      },
      {
        note: 'Vše se ukládá průběžně jen do tohoto zařízení (IndexedDB). Po prvním načtení aplikace funguje i bez internetu.',
      },
    ],
  },
  {
    id: 'install',
    title: 'iPad: Přidat na plochu',
    summary: 'Instalace aplikace jako ikony pro trvalý offline provoz.',
    keywords: ['ipad', 'safari', 'plocha', 'sdílet', 'instalace', 'home screen', 'pwa', 'ikona'],
    blocks: [
      {
        steps: [
          'Otevřete aplikaci v **Safari** (ne v Chrome) při připojení k internetu a počkejte na zelený štítek **Offline připraveno**.',
          'Klepněte na ikonu **Sdílet** (čtvereček se šipkou nahoru).',
          'Zvolte **Přidat na plochu** a potvrďte **Přidat**.',
          'Aplikaci dál spouštějte vždy z ikony **Fyzotesty** na ploše.',
        ],
      },
      {
        heading: 'Proč z ikony',
        bullets: [
          'Celá obrazovka bez lišty Safari.',
          'Chrání uložená data před 7denním automatickým mazáním dat webů v Safari.',
          'Offline provoz funguje spolehlivě jen po instalaci přes HTTPS.',
        ],
      },
      {
        heading: 'Tipy pro iPad',
        bullets: [
          'Aplikace je navržena na výšku i na šířku; vlastní klávesnice v terénu nezakrývá obrazovku.',
          'Zvuk nesmí být ztlumený a boční přepínač ztlumení (Silent) musí být vypnutý (CMT pípání, klepnutí na kolo). Po aktualizaci klepněte na **Aktualizovat** a znovu na **Start**.',
          'Zálohy a exporty ukládejte do aplikace **Soubory**.',
        ],
      },
    ],
  },
  {
    id: 'offline',
    title: 'Offline a online',
    summary: 'Co funguje bez internetu a kdy je internet potřeba.',
    keywords: ['internet', 'letadlo', 'wifi', 'síť', 'cache', 'bez připojení'],
    blocks: [
      {
        heading: 'Funguje offline',
        bullets: [
          'Import, prezence, zadávání výkonů, stopky, bodování.',
          'Osvědčení PDF, tabulky, ZIP a JSON záloha.',
          'Příprava příloh e-mailu a sdílecí panel (Mail).',
        ],
      },
      {
        heading: 'Vyžaduje internet',
        bullets: [
          '**Aktualizovat** – kontrola a načtení nové verze aplikace.',
          'Volitelný koncept v Gmailu (viz sekce Gmail).',
          'Samotné odeslání e-mailu (podle vaší aplikace Mail).',
        ],
      },
      {
        heading: 'Test před terénem',
        steps: [
          'Zavřete aplikaci i Safari.',
          'Zapněte **Režim letadlo**.',
          'Spusťte aplikaci z ikony na ploše – musí naběhnout.',
          'Zadejte zkušební výkon a vygenerujte PDF osvědčení.',
        ],
      },
    ],
  },
  {
    id: 'update',
    title: 'Aktualizovat aplikaci (PWA)',
    summary: 'Jak načíst novou verzi bez ztráty dat.',
    keywords: ['aktualizace', 'verze', 'update', 'obnovit', 'nová verze', 'pwa'],
    blocks: [
      {
        steps: [
          'Připojte se k internetu.',
          'Klepněte na **Aktualizovat** (úvodní obrazovka nebo horní lišta).',
          'Aplikace zkontroluje novou verzi; pokud existuje, načte ji. Jinak napíše „Máte nejnovější verzi“.',
        ],
      },
      {
        note: 'Když je nová verze už stažená, tlačítko zežloutne a bliká („Aktualizovat (nová verze)“). Uložená data se aktualizací nemažou. Aktualizujte mezi prověrkami, ne uprostřed zadávání.',
      },
    ],
  },
  {
    id: 'import',
    title: 'Import: šablona a Excel',
    summary: 'Šablona pro personální oddělení a nahrání seznamu osob.',
    keywords: ['xlsx', 'excel', 'csv', 'šablona', 'import', 'seznam', 'schránka', 'sloupce', 'skupina', '2c'],
    blocks: [
      {
        heading: 'Šablona k rozeslání',
        steps: [
          'Na úvodní obrazovce nebo v kroku **1. Seznam & Import** stáhněte prázdnou šablonu **Excel (.xlsx)** nebo **CSV**.',
          'Odešlete ji na personální oddělení k vyplnění (obsahuje i list Návod).',
          'K vyzkoušení je k dispozici i **vzorová vyplněná šablona** (smyšlená data).',
        ],
      },
      {
        heading: 'Nahrání seznamu',
        steps: [
          'Vytvořte nový termín a zkontrolujte datum, vedoucího komise a přepínač výjimky **2C**.',
          'Naimportujte `.xlsx` / `.csv` nebo vložte tabulku ze schránky.',
          'Zkontrolujte odhadnuté pohlaví (M / Ž) a skupiny.',
        ],
      },
      {
        heading: 'Sloupce',
        bullets: [
          'Povinné: **příjmení**, **jméno**, **datum narození**, **skupina** (2, 2C, 3 nebo 4).',
          'Volitelné: hodnost, titul, OEC.',
          'Funguje i původní pracovní sešit PČR (hodn., prijmeni, dat_nar, sk_tp…).',
        ],
      },
    ],
  },
  {
    id: 'attendance',
    title: 'Prezence a startovní čísla',
    summary: 'Kontrola podle dokladu, označení přítomných, čísla podle pořadí nebo abecedy.',
    keywords: ['prezence', 'přítomen', 'nepřítomen', 'označit všechny', 'čísla', 'abeceda', 'startovní', 'vyřadit', 'doplnit'],
    blocks: [
      {
        steps: [
          'U každého ověřte **jméno a datum narození** podle služebního průkazu / OP.',
          'Nejrychleji: klepněte na **Označit všechny přítomné** a potom u nepřítomných klepněte na zelené **Přítomen** (změní se na **Nepřítomen**).',
          'Chybějící osobu přidáte tlačítkem **Doplnit osobu**.',
          'Klepněte na **Vyřadit nepřítomné** – zmizí ze seznamu.',
          'Přidělte čísla: **Automaticky přiřadit startovní čísla (1..N)** podle pořadí v seznamu, nebo **Přiřadit čísla podle abecedy**.',
        ],
      },
      {
        note: 'Startovní číslo lze kdykoli ručně přepsat přímo v řádku.',
      },
    ],
  },
  {
    id: 'field',
    title: 'Terén: čl. běh, kliky, CMT',
    summary: 'Zadávání výkonů vlastní klávesnicí; stopky čl. běhu; CMT odpočet s pípáním.',
    keywords: [
      'terén',
      'člunkový',
      'čl. běh',
      'stopky',
      'kliky',
      'cmt',
      'pípání',
      'odpočet',
      'klávesnice',
      '+1',
      'potvrdit',
      'dns',
      'skupina 3',
      'skupina 4',
    ],
    blocks: [
      {
        heading: 'Základ',
        bullets: [
          'Nahoře přepínáte disciplíny: **čl. běh 4×10 m**, **Kliky**, **CMT (2 min)**, **Běh 1000 m**.',
          'Fronta vlevo je seřazená podle startovních čísel.',
          'Skupiny **3 a 4** jsou u Kliků automaticky přeskočeny („nekoná“).',
          '**POTVRDIT A DALŠÍ** uloží výkon a skočí na dalšího bez výkonu. Tlačítko je přišpendlené dole, DNS / Vymazat / Potvrdit se vejdou bez rolování.',
        ],
      },
      {
        heading: 'Čl. běh',
        bullets: [
          'Zadejte např. `107` → vyhodnotí se jako **10,7 s** (lze i s čárkou nebo tečkou).',
          'Nebo použijte **stopky označeného** uchazeče: **Start** / **Stop** – naměřený čas se zaokrouhlí na **1 desetinu** (podle ZPPP) a zapíše do pole výkonu. (Oddělené od hromadných stopek 1 km.)',
        ],
      },
      {
        heading: 'Kliky',
        bullets: [
          'Zadejte počet kliků nebo klepejte **+1** (vpravo u okraje, vhodné pro palec na tabletu); skupiny 3 a 4 se přeskakují.',
        ],
      },
      {
        heading: 'CMT (2 min)',
        steps: [
          'Spusťte vestavěný **odpočet 2:00** (počítá se podle systémových hodin, uspání iPadu ho nezpomalí). Klepnutí na **Start** (nebo první klávesu) odemkne zvuk na iPadu Safari/PWA – musíte slyšet krátké potvrzení.',
          'Počet opakování zapisujte tlačítkem **+1** vpravo u okraje klávesnice.',
          'Odpočet **dvakrát krátce pípne** při zbývající **1:00, 0:30 a 0:15**; od **0:05** pípne každou sekundu (5…1) a na konci zazní závěrečný signál.',
        ],
      },
      {
        note: 'Pípání funguje offline. Na iPadu vypněte Silent/ztlumení, zvedněte hlasitost a po aktualizaci aplikace klepněte **Aktualizovat**.',
      },
    ],
  },
  {
    id: 'run',
    title: 'Běh 1 km: stopky, kola, rozběhy',
    summary: 'Hromadné stopky pro celou skupinu, počítání kol, rozběhy 1–10 / 11–20, filtr „jen bez času“.',
    keywords: ['běh', '1000', '1 km', 'stopky', 'hromadné', 'kola', 'poslední kolo', 'rozběh', 'filtr', 'bez času', 'start', 'reset', 'cíl'],
    blocks: [
      {
        heading: 'Hromadné stopky a kola',
        steps: [
          'U disciplíny **Běh** otevřete **Hromadné stopky** a klepněte na **START** – jedny stopky běží pro celou skupinu.',
          'Nastavte **počet kol** (1–30) tlačítky − / + nebo rychle **3 / 10 / 11**. Změna je možná i za běhu.',
          'Při každém průchodu klepněte na **startovní číslo** (kartu) běžce – zapíše se kolo (např. 2/3). Klepnutí potvrdí krátké pípnutí (vibrace na iOS často nejde – rozhodující je zvuk). Omylem zapsané kolo vrátí tlačítko **Kolo** (↩) na kartě.',
          'Při vstupu do **posledního kola** karta zčervená se štítkem „Poslední kolo“ a zazní dvojité pípnutí (bez posunu ostatních karet).',
          'Klepnutí na číslo v posledním kole je **cíl** – čas se automaticky zapíše ze společných stopek. Lze vrátit tlačítkem **Zrušit**.',
        ],
      },
      {
        note: 'Stopky se počítají podle systémových hodin a ukládají se průběžně: uspání iPadu, **Skrýt** okno ani přepnutí kroku čas neztratí. Klepání na čísla funguje až po START. **Reset** vynuluje stopky a kola, uložené časy zůstanou.',
      },
      {
        heading: 'Rozběhy 1–10 a 11–20',
        steps: [
          'Nad kartami použijte lištu **Všichni / Rozběh 1 / Rozběh 2 …** (**+** / **−** přidá nebo odebere rozběh).',
          'Zapněte **Přiřadit běžce do R…** a klepáním na karty běžce zařaďte, nebo zadejte **od – do** (např. 1–10) a klepněte na **Zařadit čísla do Rozběhu N**. Ukončete tlačítkem **Hotovo**.',
          'Vyberte **Rozběh 1** → **START** → doběhy → **Reset**.',
          'Vyberte **Rozběh 2** (např. čísla 11–20) → znovu **START**.',
        ],
      },
      {
        heading: 'Filtr „jen bez času“',
        bullets: [
          'Skryje běžce s už uloženým časem (kombinuje se s rozběhem).',
          'Hotoví zůstávají zelení, nedokončení jantaroví.',
          'Přiřazení do rozběhů se pamatuje pro daný termín.',
        ],
      },
    ],
  },
  {
    id: 'results',
    title: 'Výsledky a export (PDF, tabulka)',
    summary: 'Kontrola bodů, osvědčení PDF a souhrnné tabulky.',
    keywords: [
      'výsledky',
      'export',
      'pdf',
      'osvědčení',
      'tabulka',
      'xlsx',
      'csv',
      'zip',
      'splnil',
      'body',
      'hromadné',
      'náhled',
      'tiskové a4',
    ],
    blocks: [
      {
        heading: 'Kontrola',
        bullets: [
          'Body a splnění minima v disciplínách (červeně pod 4 b.), modrý štítek = splnění na výjimku **2C**.',
          'Platnost osvědčení (+18 měsíců) se uvádí jen při splnění.',
        ],
      },
      {
        heading: 'Osvědčení PDF',
        steps: [
          'Zvolte rozsah: **Všichni / Jen Splnil(a) / Ruční výběr**.',
          'Vytvořte jednotlivé osvědčení, hromadné PDF, nebo jednotlivá PDF v **ZIPu**.',
          '**Náhled osvědčení** nejdřív vygeneruje soubor a zobrazí ho (na iPadu / PWA vykreslí stránky přímo v aplikaci; v prohlížeči často v novém okně). Z náhledu lze **Uložit / Sdílet**.',
          'Volitelně zapněte celkový počet bodů vpravo nahoře (Nastavení).',
        ],
      },
      {
        heading: 'Souhrnná tabulka',
        bullets: [
          'Excel (`.xlsx`), CSV (UTF-8), tiskové PDF (A4 na šířku).',
          '**Náhled Tiskové A4 PDF** zobrazí souhrnnou tabulku ke kontrole stejně jako náhled osvědčení (pdf.js v aplikaci / nové okno v prohlížeči) – bez uložení.',
          '**Export základ** – jen dvě PDF: souhrnná tabulka + jedno hromadné osvědčení (rozsah jako u hromadného PDF). Bez ZIP.',
          '**Exportovat vše (ZIP)** – kompletní balíček včetně jednotlivých PDF a JSON zálohy.',
        ],
      },
      {
        note: 'Bez nahrané šablony osvědčení aplikace upozorní a nabídne pokračovat bez ní (formulář bez podpisu a razítka). Viz sekce Šablona osvědčení.',
      },
    ],
  },
  {
    id: 'certificate',
    title: 'Šablona osvědčení (podpis, razítko)',
    summary: 'Nahrání vlastní šablony lokálně na zařízení – nikdy do repozitáře.',
    keywords: ['šablona', 'osvědčení', 'razítko', 'podpis', 'nahrát', 'pdf', 'png', 'jpeg', 'nastavení'],
    blocks: [
      {
        steps: [
          'Otevřete **Nastavení útvaru** → **Šablona osvědčení** → **Nahrát šablonu**.',
          'Vyberte soubor PDF / PNG / JPEG (A4 na výšku; u PDF se použije 1. strana).',
          'Šablona se uloží do zařízení, funguje offline a je součástí JSON zálohy termínu.',
        ],
      },
      {
        heading: 'Jak šablona funguje',
        bullets: [
          'Musí být **celý prázdný formulář** osvědčení včetně hlavičky, popisků, jména vedoucího, podpisu a razítka.',
          'Aplikace do ní jen doplní hodnoty (jméno, datum narození, skupinu, Splnil/a, datum, platnost).',
          'Útvar a vedoucí z Nastavení se při použití šablony netisknou – jsou už v šabloně.',
        ],
      },
      {
        note: 'Podpis, razítko ani šablona se do repozitáře ani na server neukládají – zůstávají jen v zařízení. Zálohu se šablonou ukládejte do soukromého úložiště.',
      },
    ],
  },
  {
    id: 'email',
    title: 'Odeslání e-mailem a potvrzení',
    summary: 'Přílohy se připraví v aplikaci, e-mail odesíláte vy v aplikaci Mail.',
    keywords: ['email', 'e-mail', 'mail', 'příjemce', 'přílohy', 'sdílet', 'odeslat', 'potvrzení', 'komu'],
    blocks: [
      {
        note: 'Aplikace nikdy neodešle e-mail sama. Vždy ho odesíláte vy po kontrole příjemců a příloh.',
      },
      {
        heading: 'Jednorázové nastavení příjemců',
        bullets: [
          'Nastavení → **E-mailový export**: *Výchozí příjemce* (jedna adresa, při prvním použití ji zadejte) a volitelně *Další příjemci* oddělené čárkou.',
          'V aplikaci ani v repozitáři žádná adresa předvyplněná není. Adresy zůstávají v zařízení a jsou součástí JSON zálohy.',
        ],
      },
      {
        heading: 'Postup',
        steps: [
          'Na stránce Výsledky & Export klepněte na **Odeslat e-mailem…** (nebo na ikonu obálky u konkrétní osoby).',
          'Zvolte, co poslat (u osvědčení platí vybraný rozsah).',
          'Zkontrolujte příjemce; jednotlivé adresy můžete pro tuto zprávu odškrtnout.',
          'Klepněte na **Připravit přílohy** – zobrazí se soubory s velikostí. Zatím se nic neodeslalo.',
          'Klepněte na **Zkopírovat příjemce** → **Otevřít sdílecí panel (Mail)** → zvolte Mail a adresy vložte do pole *Komu*.',
          '**Potvrzení:** po použití sdílecího panelu aplikace zobrazí zprávu „Odeslání potvrzujete v aplikaci Mail“. Odeslání vždy potvrzujete sami v Mailu – aplikace sama nic neodešle.',
        ],
      },
      {
        heading: 'Když sdílení nejde',
        bullets: [
          '**Stáhnout přílohy** a přiložit je ručně.',
          '**Nový e-mail s příjemci (bez příloh)** otevře Mail s adresami a předmětem (odkaz mailto přílohy neumí).',
        ],
      },
    ],
  },
  {
    id: 'gmail',
    title: 'Gmail (volitelné, online)',
    summary: 'Nepovinný koncept v Gmailu přes vlastní Google OAuth Client ID.',
    keywords: ['gmail', 'google', 'oauth', 'client id', 'koncept', 'volitelné'],
    blocks: [
      {
        note: 'Zcela volitelné. Bez Client ID je funkce vypnutá (výchozí) a aplikace se nikdy nepřipojuje k serverům Googlu.',
      },
      {
        steps: [
          'V Nastavení vyplňte vlastní **Google OAuth Client ID** (aplikace žádné nemá).',
          'Po **Připravit přílohy** se v dialogu objeví blok **Koncept v Gmailu**.',
          '**Připravit přihlášení Google** → **Vytvořit koncept v Gmailu** (nejdřív zobrazí potvrzovací dialog s příjemci a přílohami) uloží pouze koncept. Odešlete ho sami ve složce Koncepty.',
        ],
      },
      {
        bullets: [
          'Vyžaduje internet; přístupový token se neukládá.',
          'Client ID vytvoříte v Google Cloud Console (OAuth klient typu Web application, scope `gmail.compose`).',
          '**Nikdy** nezadávejte client secret.',
        ],
      },
    ],
  },
  {
    id: 'backup',
    title: 'Záloha a soukromí',
    summary: 'Kam se data ukládají a jak je zálohovat.',
    keywords: ['záloha', 'json', 'soukromí', 'data', 'indexeddb', 'zip', 'soubory'],
    blocks: [
      {
        bullets: [
          'Osobní údaje a výsledky zůstávají jen v paměti zařízení (IndexedDB), žádný server.',
          'Po skončení měření uložte **Exportovat vše (ZIP)** nebo JSON zálohu do aplikace **Soubory**.',
          'Zálohy, šablonu osvědčení ani seznamy osob nikdy nenahrávejte do veřejného repozitáře.',
        ],
      },
    ],
  },
];

export function stripHelpMarkup(text: string): string {
  return text.replace(/\*\*(.+?)\*\*/g, '$1').replace(/`(.+?)`/g, '$1');
}

export function foldDiacritics(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

function sectionHaystack(section: HelpSection): string {
  const parts: string[] = [section.title, section.summary, ...section.keywords];
  for (const b of section.blocks) {
    if (b.heading) parts.push(b.heading);
    if (b.note) parts.push(b.note);
    parts.push(...(b.steps ?? []), ...(b.bullets ?? []));
  }
  return foldDiacritics(stripHelpMarkup(parts.join(' \n ')));
}

/** Každé slovo dotazu musí být obsaženo (bez diakritiky, bez ohledu na velikost). */
export function filterHelpSections(query: string, sections: HelpSection[] = HELP_SECTIONS): HelpSection[] {
  const words = foldDiacritics(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return sections;
  return sections.filter((s) => {
    const hay = sectionHaystack(s);
    return words.every((w) => hay.includes(w));
  });
}
