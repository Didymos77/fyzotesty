# Fyzotesty – Offline aplikace pro fyzické prověrky PČR

100% offline webová aplikace (PWA) určená pro iPad (Safari) i stolní prohlížeč. Po prvním načtení nevyžaduje internetové připojení, nevyužívá žádný server ani externí CDN a všechna osobní data i výsledky zůstávají výhradně v lokální paměti zařízení (IndexedDB).

---

## Nápověda v aplikaci

Aplikace obsahuje vlastní českou **Nápovědu** s vyhledáváním (funguje i offline), takže návod je po ruce přímo na iPadu. Otevřete ji tlačítkem **Nápověda** (ikona otazníku) na úvodní obrazovce nebo v horní liště termínu, případně odkazem **Nápověda** / **Nápověda k e-mailu** v *Nastavení útvaru*. Na úvodní obrazovce vede upozornění „Jak nainstalovat“ rovnou na sekci o instalaci.

Okno má vlevo (na úzkém displeji nahoře) seznam sekcí a pole **Hledat v nápovědě** (hledá bez ohledu na diakritiku). Sekce odpovídají tomuto návodu:

<!-- help-sections:start (hlídá test src/help/helpContent.test.ts; zdroj textu je src/help/helpContent.ts) -->
- Rychlý start – kapitola 3
- iPad: Přidat na plochu – kapitola 2 a „Přidat na plochu iPadu“
- Offline a online – kapitola 2
- Aktualizovat aplikaci (PWA) – kapitola 2, bod 5
- Import: šablona a Excel – kapitola 3, „Příprava před prověrkami“ a krok 1
- Prezence a startovní čísla – kapitola 3, krok 2
- Terén: čl. běh, kliky, CMT – kapitola 3, krok 3
- Běh 1 km: stopky, kola, rozběhy – kapitola 3, „Hromadné stopky Běhu“
- Výsledky a export (PDF, tabulka) – kapitola 3, krok 4
- Šablona osvědčení (podpis, razítko) – kapitola 1a
- Odeslání e-mailem a potvrzení – kapitola 3, „Odeslání výstupů e-mailem“
- Gmail (volitelné, online) – kapitola 3, „Volitelně online“
- Záloha a soukromí – kapitola 1a, „Bezpečnost veřejného repozitáře“
<!-- help-sections:end -->

Text nápovědy je stručnější než tento dokument (krátké praktické kroky); při změně postupu upravte obojí – `src/help/helpContent.ts` a tento soubor.

---

## 1. Spuštění a nasazení

### Varianta A – Připravený produkční balíček (`dist/`)
Složka `dist/` obsahuje kompletní statickou aplikaci (HTML, JS, CSS, české fonty Liberation, ikony a Service Worker). `dist/` se do repozitáře necommituje – nejdřív ji vytvořte (`npm install && npm run build`). Pak ji nasaďte na libovolný HTTPS statický hosting (např. GitHub Pages, Cloudflare Pages, Netlify nebo interní webový server) **nebo** spusťte lokálně na počítači:

```bash
npm install
npm run build
npx serve dist
# nebo bez ruční služby:
npm run preview -- --host
```

> **Poznámka pro iPad / Safari:** Service Worker pro offline režim funguje pouze přes **HTTPS** (nebo `localhost`). Na statickém HTTPS hostingu se aplikace nainstaluje jedním krokem a poté funguje trvale bez internetu.

### Varianta B – Vývojový režim a testy
```bash
npm install
npm test        # ověření bodovacího jádra, importu, PDF a ZIP exportu
npm run dev     # lokální vývojový server
npm run build   # vytvoření produkčního balíčku do dist/
```

---

## 1a. Nasazení na GitHub Pages (Didymos77)

**Adresa aplikace:** https://didymos77.github.io/fyzotesty/

Aplikace používá relativní `base: './'`, takže funguje na podadrese `/fyzotesty/` (manifest, Service Worker i assety). Složka `dist/` se do repozitáře **necommituje** (je v `.gitignore`); workflow `.github/workflows/pages.yml` ji při každém pushi do `main` vytvoří (`npm ci`, `npm test`, `npm run build`) a nasadí na Pages (v nastavení repozitáře: Settings → Pages → Source = **GitHub Actions**).

### Bezpečnost veřejného repozitáře
- V repozitáři nejsou **žádné osobní údaje, podklady (pokyny, Word/PDF/Excel), šablona osvědčení ani obrázky podpisu/razítka**. Ukázková data jsou smyšlená. `.gitignore` vylučuje `pdf, docx, rtf, xml, xlsx, csv, zip, jpg, png` (kromě ikon aplikace) a složky `uploads/`, `podklady/`, `sablony/`, `exports/`.
- Aplikace i Pages jsou označeny `noindex, nofollow` (meta tag + `robots.txt`). Poznámka: u GitHub Pages ležícího na podadrese `/fyzotesty/` nemá `robots.txt` pro vyhledávače plnou váhu, hlavní ochranou je meta tag.
- **Šablona osvědčení (podpis, razítko) se nahrává až na zařízení** (iPad): Nastavení útvaru → *Šablona osvědčení* → *Nahrát šablonu* (PDF/PNG/JPEG, A4 na výšku, PDF = 1. strana). Uloží se do IndexedDB, funguje offline a je součástí JSON zálohy termínu (po obnově zálohy na novém iPadu se šablona obnoví, pokud tam ještě žádná není). Šablona musí být **celý prázdný formulář osvědčení** (hlavička útvaru, nadpis, tabulka s popisky, patička, jméno vedoucího komise, podpis a razítko). Aplikace do ní jen **doplní hodnoty** (hodnostní označení, titul a příjmení, jméno, datum narození, č. průkazu, skupinu, platnost, slovo *Splnil/a* / *Nesplnil/a* před větou „… požadavky …“, datum testu a „V … dne <datum>“, volitelně celkový počet bodů vpravo nahoře) písmem Liberation Sans na pevné souřadnice podle šablony z původního DOCX (A4 na výšku); texty a rámečky šablony znovu nekreslí. Řádek „V … dne“ a věta o splnění se v šabloně překryjí bílou plochou a vykreslí se znovu (aby se vešlo datum a slovo Splnil/a). Útvar a vedoucí komise v nastavení se při použití šablony netisknou (jsou už v šabloně); používají se jen při tisku bez šablony. Jednotlivé i hromadné osvědčení (včetně ZIP) používají stejný postup. Šablonu, která obsahuje jen podpis a razítko, by v tomto režimu vytiskla stránku bez popisků a tabulky. Bez šablony aplikace při tisku zobrazí upozornění a nabídne pokračovat bez ní.
- Politika CSP v `index.html` povoluje kromě vlastního původu pouze hostitele Googlu nutné pro volitelný koncept v Gmailu (`accounts.google.com`, `gmail.googleapis.com`); bez zadaného Client ID se na ně aplikace nikdy nepřipojí a offline provoz se nemění.
- Citlivý obsah (JSON záloha se šablonou, exporty) ukládejte jen na zařízení nebo do soukromého úložiště, nikdy do tohoto repozitáře.

### Přidat na plochu iPadu
1. Na iPadu otevřete v **Safari** (ne v Chrome) adresu https://didymos77.github.io/fyzotesty/ a počkejte na úplné načtení (kvůli offline cache).
2. Klepněte na ikonu **Sdílet** (čtverec se šipkou nahoru) v horní liště.
3. Zvolte **Přidat na plochu** (Add to Home Screen) a potvrďte **Přidat**.
4. Spusťte aplikaci z ikony **Fyzotesty** na ploše. Po prvním otevření funguje i bez internetu.

---

## 2. Instalace na iPad (100% offline provoz)

1. Otevřete adresu aplikace na iPadu v **Safari** (při připojení k internetu).
2. Vyčkejte 2–3 sekundy, až se v horní liště rozsvítí zelený indikátor **„Offline připraveno“**.
3. Klepněte na ikonu **Sdílet** (čtverec se šipkou nahoru) → vyberte **„Přidat na plochu“** → potvrďte **Přidat**.
4. Aplikaci následně spouštějte **pouze přes ikonu „Fyzotesty“ na ploše iPadu** (celoobrazovkový režim a ochrana proti 7dennímu mazání dat Safari ITP).
5. **Aktualizace aplikace:** na úvodní obrazovce i v horní liště termínu je tlačítko **Aktualizovat**. Klepnutím aplikace (při připojení k internetu) zkontroluje novou verzi a pokud existuje, načte ji; jinak napíše „Máte nejnovější verzi“. Když je nová verze již stažená, tlačítko zežloutne a bliká („Aktualizovat (nová verze)“). Data v zařízení se aktualizací nemažou.
6. **Ověření offline režimu:** Zapněte na iPadu **Režim letadlo**, otevřete ikonu na ploše, zadejte testovací výkon a vygenerujte PDF osvědčení. Vše musí běžet bez internetu.

---

## 3. Doporučený pracovní postup v terénu

### Příprava před prověrkami (šablony pro personální oddělení)
- Přímo na úvodní obrazovce nebo v kroku **1. Seznam & Import** si můžete stáhnout:
  - **Prázdnou šablonu Excel (`.xlsx`)** nebo **CSV (`.csv`)** k odeslání na personální oddělení (obsahuje i list *Návod*),
  - **Vzorovou vyplněnou šablonu** pro rychlé vyzkoušení.
- Povinné sloupce: `příjmení`, `jméno`, `datum narození`, `skupina` (`2`, `2C`, `3` nebo `4`). Volitelné: `hodnost`, `titul`, `OEC`.
- Import podporuje i původní pracovní sešity PČR (`hodn.`, `prijmeni`, `dat_nar`, `sk_tp`, `čl_V`…).

### Krok 1 – Seznam & Import
- Vytvořte nový termín, zkontrolujte datum prověrek, vedoucího komise a přepínač výjimky **2C**.
- Naimportujte `.xlsx` / `.csv` nebo vložte tabulku ze schránky (Copy & Paste).
- Zkontrolujte automaticky odhadnuté pohlaví (`M` / `Ž` pro správný tvar *Splnil/Splnila*) a skupiny.

### Krok 2 – Prezence & Čísla (na místě podle dokladu)
- Před zahájením disciplín ověřte u každého přihlášeného **jméno a datum narození** podle služebního průkazu / OP.
- Nejrychleji: klepněte na **Označit všechny přítomné** a potom u těch, kdo nepřišli, klepněte na zelené **Přítomen** (změní se na **Nepřítomen**). Jednotlivě lze také klepat na **Přítomen** / **Nepřítomen**; chybějící osobu přidáte tlačítkem **Doplnit osobu**.
- Klepněte na **Vyřadit nepřítomné** – nepřítomní zmizí ze seznamu.
- Klepněte na **Automaticky přiřadit startovní čísla (1..N)** (dle pořadí v seznamu) nebo **Přiřadit čísla podle abecedy** – přítomným se přidělí čísla 1–N. Jakékoliv startovní číslo lze kdykoliv ručně přepsat přímo v řádku.

### Krok 3 – Terén (zadávání disciplín)
- Přepínejte mezi 4 disciplínami: **čl. běh 4×10 m**, **Kliky**, **CMT (2 min)** a **Běh 1000 m**.
- Fronta vlevo je seřazena podle startovních čísel. Účastníci skupin **3 a 4** jsou u *Kliků* automaticky přeskočeni (*Sk. 3 – nekoná*).
- Vlastní dotyková klávesnice neskrývá obrazovku systémovou klávesnicí iPadu:
  - čl. běh: zadání např. `107` se samo vyhodnotí jako `10,7 s` (lze psát i s čárkou/tečkou). Případně použijte **stopky označeného** uchazeče (**Start** / **Stop**) – naměřený čas se zaokrouhlí na **jednu desetinu sekundy** dle tabulek ZPPP a zapíše do pole výkonu (nezaměňovat s hromadnými stopkami běhu 1 km).
  - Běh 1000 m: zadání `359` se vyhodnotí jako `3:59` (k dispozici jsou i **Hromadné stopky** s počítáním kol, viz níže).
  - Kliky a CMT: tlačítko `+1` je u **pravého** okraje klávesnice (vedle nuly; mazání vlevo) kvůli ovládání palcem na tabletu.
  - CMT: vestavěný **odpočet 2:00** (počítá se podle systémových hodin, takže ho uspání iPadu nezpomalí) se zvukovým signálem a tlačítkem `+1`. Klepnutí na **Start** (nebo první klávesu) odemkne Web Audio na iPadu Safari/PWA a krátce pípne. Odpočet **dvakrát pípne při zbývající 1:00, 0:30 a 0:15**; od **0:05** pípne každou sekundu (5…1) a na nule zazní závěrečný signál. Offline; na iPadu vypněte Silent/ztlumení a po aktualizaci klepněte **Aktualizovat**.
- Po klepnutí na **POTVRDIT A DALŠÍ** se výkon ihned uloží do zařízení a kurzor skočí na dalšího nezadaného účastníka. Tlačítko Potvrdit je přišpendlené ve spodní části obrazovky a rozvržení (včetně stopek čl. běhu, odpočtu CMT a tlačítka Hromadné stopky) se na nižších displejích iPadu zhušťuje, aby se klávesnice i tlačítka DNS / Vymazat / Potvrdit vešly bez rolování (na výšku i na šířku, s respektováním lišty Safari a spodního pruhu iPadu).

#### Hromadné stopky Běhu (více kol)
1. U disciplíny **Běh** otevřete **Hromadné stopky**. Stopky se spouští **jednou pro všechny** tlačítkem **START** (společný start) a jedny běží pro celou skupinu.
2. **Počet kol je nastavitelný** (1–30) tlačítky **−** / **+** nebo rychlou volbou **3 / 10 / 11** (např. 3 kola venku, 10 nebo 11 kol v tělocvičně). Lze jej změnit před startem i za běhu; hodnota se pamatuje v zařízení.
3. Při každém průchodu klepněte na **startovní číslo** běžce (kartu s číslem). Tím se mu zapíše kolo; aktuální stav je vidět na kartě jako např. **2/3** a v pruhu kol pod ním. Každé platné klepnutí potvrdí krátké pípnutí (vibrace na iOS často nejde – rozhodující je zvuk; **START** stopek nejdřív odemkne zvuk). Omylem zapsané kolo vrátíte tlačítkem **Kolo** (↩) na kartě. Opakované klepnutí na stejné číslo během 1,5 s se ignoruje.
4. Jakmile běžec **vstoupí do posledního kola**, karta zůstane červeně zvýrazněná se štítkem „Poslední kolo“ a zazní dvojité pípnutí. Globální lišta přes celou obrazovku se už nezobrazuje (nehýbe s ostatními kartami).
5. Klepnutí na číslo běžce v posledním kole je **cíl**: jeho čas se **automaticky zapíše ze společných stopek** (stejně jako dříve) a karta zezelená s časem a body. Zápis lze tlačítkem **Zrušit** vrátit; běžec se pak vrátí do posledního kola.
6. Klepání na čísla funguje až po spuštění stopek. Tlačítko **Reset** vynuluje stopky i počítadla kol (již uložené časy zůstanou). Stopky se počítají podle systémových hodin a stav (čas, kola) se průběžně ukládá do zařízení: uspání iPadu, zavření okna stopek (**Skrýt**) ani přepnutí kroku nahoře čas neztratí. Při pokusu odejít z kroku 3 za běhu stopek aplikace upozorní; na kartě v kroku 3 je pruh „Hromadné stopky běží na pozadí“ s tlačítkem **Otevřít**.
7. **Rozběhy a filtry (pro větší skupiny):** nad kartami je lišta **Všichni / Rozběh 1 / Rozběh 2 …** (tlačítka **+** / **−** přidají nebo odeberou poslední rozběh; u každého je vidět počet v cíli/celkem). Vyberte rozběh, zapněte **Přiřadit běžce do R…** a klepáním na karty běžce do rozběhu zařaďte či vyřaďte, nebo rychle zadejte **od – do** (např. 1–10) a klepněte na **Zařadit čísla do Rozběhu N** (kdykoli, i za běhu; časy se v tomto režimu nezapisují; ukončíte tlačítkem **Hotovo**). Potom se po výběru rozběhu zobrazí jen jeho karty. Přiřazení se pamatuje v zařízení **pro daný termín**. Typický postup: Rozběh 1 = čísla 1–10 → START, doběhy → **Reset**; Rozběh 2 = čísla 11–20 → znovu START.
8. Filtr **jen bez času** skryje běžce s již uloženým časem (lze kombinovat s rozběhem). Hotoví zůstávají zelení, nedokončení jantaroví. Pro další rozběh stačí **Reset** (uložené časy zůstanou), vybrat další rozběh a znovu **START**.

### Krok 4 – Výsledky & Export
- Přehled bodů, splnění minima v jednotlivých disciplínách (červené zvýraznění pod 4 b.), splnění na výjimku **2C** (modrý štítek) a platnosti osvědčení (`+18 měsíců` jen při splnění; při nesplnění zůstává prázdná).
- **Osvědčení PDF (A4 na výšku):** s nahranou šablonou (podpis a razítko, viz sekce 1a) se hodnoty doplní do šablony; bez šablony aplikace upozorní a vytiskne formulář bez podpisu a razítka (volné místo pro fyzický podpis a razítko komise); volitelný slabý součet bodů vpravo nahoře v záhlaví, možnost hromadného PDF (všichni / jen Splnil(a) / ruční výběr) i jednotlivých PDF v ZIPu. Tlačítko **Náhled osvědčení** soubor jen zobrazí ke kontrole (na iPadu / PWA vykreslí stránky v okně aplikace, protože nová záložka tam často nejde a Safari PDF v iframe nezobrazí; v desktopovém prohlížeči obvykle nové okno) – uložení/sdílení je oddělené tlačítko.
- **Souhrnný export:** Excel (`.xlsx`), CSV (UTF-8 BOM), tiskové PDF (A4 na šířku); tlačítko **Náhled Tiskové A4 PDF** zobrazí souhrnnou tabulku ke kontrole stejně jako náhled osvědčení (bez uložení); **Export základ** (vedle zeleného ZIP) připraví jen **dvě PDF** – souhrnnou tabulku a jedno hromadné osvědčení podle zvoleného rozsahu (bez ZIP); **Exportovat vše (ZIP)** zůstává kompletní balíček včetně jednotlivých PDF a JSON zálohy.

### Odeslání výstupů e-mailem
Výstupy (osvědčení PDF jednotlivě, hromadně i v ZIPu, souhrnná tabulka `.xlsx` / `.csv` / PDF a kompletní ZIP) lze poslat e-mailem jako přílohy. **Aplikace nikdy neodešle e-mail sama** – vždy ho odesíláte vy v aplikaci Mail (nebo v Gmailu) po kontrole příjemců a příloh.

**Nastavení příjemců (jednorázově):** Nastavení → *E-mailový export*.
- *Výchozí příjemce* – jedna adresa (při prvním použití ji zadejte, v aplikaci ani v repozitáři není předvyplněná).
- *Další příjemci* – volitelně, oddělené čárkou. Neplatné adresy aplikace odmítne; duplicity odstraní.
- Adresy se ukládají do zařízení (IndexedDB) a jsou součástí **JSON zálohy** termínu (po obnově zálohy na novém iPadu se doplní, pokud tam ještě žádné nejsou). Zálohu proto ukládejte jen do soukromého úložiště.
- Aktuální příjemci jsou vždy vidět vedle tlačítka **Odeslat e-mailem…** na stránce Výsledky & Export.

**Postup (funguje offline):**
1. Na stránce *Výsledky & Export* klepněte na **Odeslat e-mailem…** (nebo na ikonu obálky u konkrétního účastníka pro jeho osvědčení).
2. Zvolte, co poslat. U osvědčení platí rozsah vybraný nad tlačítky (Všichni / Jen Splnil(a) / Ruční výběr).
3. Zkontrolujte příjemce; jednotlivé adresy můžete pro tuto zprávu odškrtnout nebo jednorázově přidat další.
4. Klepněte na **Připravit přílohy** – zobrazí se seznam souborů s velikostí. Dosud se nic neodeslalo.
5. Klepněte na **Zkopírovat příjemce**, potom na **Otevřít sdílecí panel (Mail)**, zvolte **Mail** a v novém e-mailu vložte adresy do pole *Komu*. (Sdílecí panel iPadu neumí adresáty předvyplnit.) Odeslání potvrdíte v Mailu.
6. Pokud sdílecí panel není dostupný (jiný prohlížeč), použijte **Stáhnout přílohy** a přiložte soubory ručně; **Nový e-mail s příjemci (bez příloh)** otevře Mail jen s předvyplněnými adresami, předmětem a textem (odkaz `mailto:` přílohy neumí).

**Volitelně online – koncept v Gmailu:** v Nastavení vyplňte vlastní *Google OAuth Client ID* (aplikace žádné nemá; bez něj je funkce vypnutá a aplikace nikdy nekontaktuje servery Googlu). Po *Připravit přílohy* se v dialogu objeví blok *Koncept v Gmailu*: tlačítkem **Připravit přihlášení Google** se teprve načte přihlašovací skript Googlu, **Vytvořit koncept v Gmailu** po potvrzení a přihlášení uloží do Gmailu **pouze koncept** s přílohami. E-mail odešlete sami ve složce Koncepty. Vyžaduje internet; přístupový token se neukládá. Client ID vytvoříte v Google Cloud Console (OAuth client typu *Web application*, *Authorized JavaScript origins* = adresa aplikace, scope `gmail.compose`; vlastní účet přidejte mezi testovací uživatele). Do Nastavení nikdy nezadávejte *client secret*.

---

## 4. Úprava bodovacích tabulek
Veškeré bodové prahy, minimální počty bodů a pravidla skupin jsou uloženy v jediném souboru `src/config/scoring-config.json`. Po případné změně předpisu stačí upravit tento soubor a znovu spustit `npm run build`.
