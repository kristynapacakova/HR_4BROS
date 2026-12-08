# 8 · Stav dema a úkoly pro ostrou verzi

Souhrn z revize s HR (30. 11. 2026): co je v demu hotové, co čeká na ostrou verzi a co zbývá rozhodnout.
Podrobnosti ke každé oblasti jsou v kapitolách 1–7.

## ✅ Hotové v demu (pravidla a vazby jsou v kódu)
| Oblast | Pravidlo / funkce | Kde v kódu |
|---|---|---|
| Povinné dokumenty | Jeden zdroj pravidel pro Smlouvy → Přehled (dokumenty, směrnice, BOZP v jedné tabulce) i Dashboard | `src/lib/hr/documents.ts` |
| | HPP: smlouva, mzdový výměr, předávací protokol*, GDPR · IČO: smlouva o službách, nájem kanceláře**, zpracovatelská, předávací protokol*, GDPR · DPP/DPČ: dohoda, předávací protokol*, GDPR | |
| | \* předávací protokol jen kdo má přidělený majetek · \*\* nájem jen kdo má kancelář (remote = netýká se) | |
| | Po změně mzdy musí být nový mzdový výměr (jinak ✕ + úkol HR na Dashboardu) | `lastSalaryChangeOf` v `src/lib/hr/documents-client.ts` |
| Předávací protokol | Šablona s tabulkou majetku vyplněnou z Admin → Majetek | `tpl-4` v `mock-data.ts` |
| Deaktivace / aktivace | Obojí k datu: deaktivace = poslední den aktivní, aktivace = od prvního dne návratu; naplánované jde zrušit. Deaktivovaný (poslední den aktivní), pak se skryje všude — Tým, Dashboard, plnění, smlouvy, směrnice, odměny, pásky, faktury, přihlášení; upozorní na majetek k vrácení; návrat = nové období | `src/lib/user-status-client.ts` |
| Smlouvy ze šablony | Návrh → jednatel → uživatel → podepsáno; podpis přes DocuSeal (uloží se číslo podpisu a otisk); zmrazené znění; PDF pro HR i uživatele | `src/lib/contract-flow-client.ts` |
| Jednatel | Vybírá se v Smlouvy → Vizuál PDF; smlouvy mu chodí do Dashboardu, e-mailem a do Můj účet → Dokumenty | `src/lib/contract-signatory.ts` |
| Oprávnění ke smlouvám | Upravit (jen nepodepsanou) a smazat smí jen HR; podepsanou nejde upravit | `isLocked` |
| Archivace | Smlouvy i nahrané dokumenty jde archivovat — nepočítají se, jsou skryté, jdou dohledat | `archiveFlowContract`, `archiveStoredContract` |
| Smlouva → profil | Údaje uživatele ve smlouvě se předvyplní z Můj účet a co chybí, se do profilu doplní | `src/lib/profile-data-client.ts` |
| Faktury za kancelář | Vystavená faktura je neměnná; změna částky platí od dalšího měsíce | `freezeIssuedInvoices` v `src/lib/fakturoid.ts` |
| Šablony | Nahrání z Wordu 1:1 včetně tabulek a příloh; náhled ve vizuálu 4Bros 2026 | `src/lib/template-text.ts`, `src/lib/contract-doc.ts` |
| Odměna | HR nastaví v Uživatelích nástupní odměnu a změny od měsíce: paušál ↔ hodinovka z úvazku; propisuje se do výplat, faktur OSVČ i přehledu | `src/lib/pay-client.ts` |
| Doklady a srážky | Od lidí jen + položka a neschopenka (každý, i OSVČ); HR zadá za kohokoli proplacení nebo srážku (nemoc, neplacené volno) s návrhem částky podle Pravidel | `src/app/admin/vydaje/ExpenseAdmin.tsx` |
| Budget týmu | 5 000 Kč / člověk / rok (HR může pro rok změnit); TL přiděluje bonusy, HR schvaluje, přičte se k odměně | `src/lib/team-budget-client.ts` |
| Absence | V portálu nejsou — jen TrackDeck, bez propojení | kap. 5 |
| Kalendář akcí | HR zadává akce i narozeniny v portálu → zápis do sdíleného Google Kalendáře firmy (simulace) | `src/lib/company-events-client.ts` |
| Notifikace | Zvonek + e-mail (SMTP, jakmile se nastaví); Slack zatím ne | `pushNotification`, `src/app/api/notify-email/route.ts` |

## ⏳ Čeká na ostrou verzi (vědomě — demo je simulace)
1. **Databáze a úložiště souborů** — dnes vše v prohlížeči (localStorage), soubory do 1,2 MB. Bez DB nic nevidí ostatní uživatelé.
2. **Fakturoid API** — vystavení faktur cronem 1. den v měsíci, stav zaplacení z banky (webhook), PDF; faktury neměnné. Popis v `src/lib/fakturoid.ts`.
3. **DocuSeal** — embedded podpis, webhook `form.completed`, podepsané PDF + audit log do úložiště; pořadí podpisů jednatel → uživatel v jedné submission.
4. **PDF smluv na serveru** — dnes tisk z prohlížeče („Uložit jako PDF“); ostrá verze generuje PDF/DOCX šablonou 4Bros (headless Chrome nebo `technicka_sablona`).
5. **E-maily** — nastavit SMTP (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`, `APP_URL`); posílat ze serveru při události, s frontou.
6. **Oprávnění na serveru** — všechna pravidla „jen HR“ (úprava/mazání smluv, deaktivace, archivace) hlídat i v API, změny logovat (kdo, kdy, co).
7. **Přihlášení** — deaktivovaný uživatel nesmí projít Google SSO ani použít platnou session.
8. **Google Calendar API** — zápis akcí z portálu do sdíleného kalendáře (service account, `calendar.events`), viz kapitola 5.
9. **Analytika** (Admin panel) zatím počítá i deaktivované — přepočítat z období spolupráce.

## ❓ K rozhodnutí
| Otázka | Odpověď |
|---|---|
| DPH na fakturách za kancelář a občerstvení | |
| Nástup / odchod v půlce měsíce — faktura za kancelář celá, poměrná, nebo žádná? | |
| „Jsi s námi“ po návratu — od posledního návratu, nebo součet všech období? | |
| Doba uchování dat neaktivních uživatelů (GDPR, mzdové doklady) a kdy anonymizovat | |
| Kdo vidí mzdy — jen HR, nebo i CEO / team leadeři? | |
| Smazání podepsané smlouvy — ponechat (HR s potvrzením), nebo v ostré verzi jen archivace? | |
