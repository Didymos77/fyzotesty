# Fyzotesty – Offline aplikace pro fyzické prověrky PČR

100% offline webová aplikace (PWA) určená pro iPad (Safari) i stolní prohlížeč. Po prvním načtení nevyžaduje internetové připojení, nevyužívá žádný server ani externí CDN a všechna osobní data i výsledky zůstávají výhradně v lokální paměti zařízení (IndexedDB).

---

## 1. Spuštění a nasazení

### Varianta A – Připravený produkční balíček (`dist/`)
Složka `dist/` obsahuje kompletní statickou aplikaci (HTML, JS, CSS, české fonty Liberation, ikony a Service Worker). Stačí ji nasadit na libovolný HTTPS statický hosting (např. GitHub Pages, Cloudflare Pages, Netlify nebo interní webový server) **nebo** spustit lokálně na počítači:

```bash
npx serve dist
# nebo z kořene projektu:
npm install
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
- **Šablona osvědčení (podpis, razítko) se nahrává až na zařízení** (iPad): Nastavení útvaru → *Šablona osvědčení* → *Nahrát šablonu* (PDF/PNG/JPEG, A4 na výšku, PDF = 1. strana). Uloží se do IndexedDB, funguje offline a je součástí JSON zálohy termínu (po obnově zálohy na novém iPadu se šablona obnoví, pokud tam ještě žádná není). Šablona se tiskne jako podklad pod text osvědčení, proto by měla obsahovat jen grafiku (např. podpis, razítko), ne text osvědčení. Bez šablony aplikace při tisku zobrazí upozornění a nabídne pokračovat bez ní.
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
5. **Ověření offline režimu:** Zapněte na iPadu **Režim letadlo**, otevřete ikonu na ploše, zadejte testovací výkon a vygenerujte PDF osvědčení. Vše musí běžet bez internetu.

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
- Klepněte na **Přítomen** nebo **Nepřítomen** (případně **+ Přidat neohlášeného**).
- Klepněte na **Vyřadit nepřítomné** – nepřítomní zmizí ze seznamu.
- Klepněte na **Přiřadit startovní čísla (1–N)** – přítomným se automaticky přidělí čísla (dle pořadí nebo abecedy). Jakékoliv startovní číslo lze kdykoliv ručně přepsat přímo v řádku.

### Krok 3 – Terén (zadávání disciplín)
- Přepínejte mezi 4 disciplínami: **Člunkový běh 4×10 m**, **Kliky**, **CMT (2 min)** a **Běh 1000 m**.
- Fronta vlevo je seřazena podle startovních čísel. Účastníci skupin **3 a 4** jsou u *Kliků* automaticky přeskočeni (*Sk. 3 – nekoná*).
- Vlastní dotyková klávesnice neskrývá obrazovku systémovou klávesnicí iPadu:
  - Člunkový běh: zadání např. `107` se samo vyhodnotí jako `10,7 s` (lze psát i s čárkou/tečkou).
  - Běh 1000 m: zadání `359` se vyhodnotí jako `3:59` (k dispozici jsou i **Hromadné stopky** s počítáním kol, viz níže).
  - CMT: vestavěný **odpočet 2:00** se zvukovým signálem a tlačítkem `+1`. Odpočet navíc krátce **dvakrát pípne při zbývající 1:00, 0:30 a 0:15** (pípání funguje offline, zvuk iPadu nesmí být ztlumený).
- Po kliknutí na **ULOŽIT A DALŠÍ** se výkon ihned uloží do zařízení a kurzor skočí na dalšího nezadaného účastníka.

#### Hromadné stopky Běhu (více kol)
1. U disciplíny **Běh** otevřete **Hromadné stopky**. Stopky se spouští **jednou pro všechny** tlačítkem **START** (společný start) a jedny běží pro celou skupinu.
2. **Počet kol je nastavitelný** (1–30) tlačítky **−** / **+** nebo rychlou volbou **3 / 10 / 11** (např. 3 kola venku, 10 nebo 11 kol v tělocvičně). Lze jej změnit před startem i za běhu; hodnota se pamatuje v zařízení.
3. Při každém průchodu klepněte na **startovní číslo** běžce (kartu s číslem). Tím se mu zapíše kolo; aktuální stav je vidět na kartě jako např. **2/3** a v pruhu kol pod ním. Omylem zapsané kolo vrátíte tlačítkem **Kolo** (↩) na kartě. Opakované klepnutí na stejné číslo během 1,5 s se ignoruje.
4. Jakmile běžec **vstoupí do posledního kola**, zobrazí se výrazné červené upozornění **POSLEDNÍ KOLO** s číslem a jménem, zazní dvojité pípnutí a karta zůstane červeně zvýrazněná se štítkem „Poslední kolo“.
5. Klepnutí na číslo běžce v posledním kole je **cíl**: jeho čas se **automaticky zapíše ze společných stopek** (stejně jako dříve) a karta zezelená s časem a body. Zápis lze tlačítkem **Zrušit** vrátit; běžec se pak vrátí do posledního kola.
6. Klepání na čísla funguje až po spuštění stopek. Tlačítko **Reset** vynuluje stopky i počítadla kol (již uložené časy zůstanou).

### Krok 4 – Výsledky & Export
- Přehled bodů, splnění minima v jednotlivých disciplínách (červené zvýraznění pod 4 b.), splnění na výjimku **2C** (modrý štítek) a platnosti osvědčení (`+18 měsíců` jen při splnění; při nesplnění zůstává prázdná).
- **Osvědčení PDF (A4 na výšku):** bez podpisu a razítka (volné místo pro fyzický podpis a razítko komise), volitelný slabý součet bodů vpravo nahoře v záhlaví, možnost hromadného PDF (všichni / jen Splnil(a) / ruční výběr) i jednotlivých PDF v ZIPu.
- **Souhrnný export:** Excel (`.xlsx`), CSV (UTF-8 BOM), tiskové PDF (A4 na šířku) a **Exportovat vše (ZIP)** včetně kompletní JSON zálohy.

---

## 4. Úprava bodovacích tabulek
Veškeré bodové prahy, minimální počty bodů a pravidla skupin jsou uloženy v jediném souboru `src/config/scoring-config.json`. Po případné změně předpisu stačí upravit tento soubor a znovu spustit `npm run build`.
