# 5 · Schránka důvěry, notifikace, akce, docházka, Dashboard

## Schránka důvěry

### Feedback — zpráva (`mock-data.ts:82-123`, stavy HR v `fb-feedback-admin`)
| Pole | Význam |
|---|---|
| anonymous | anonymně (výchozí **ano**) |
| authorName | jméno, jen pokud ne anonymně (⚠️ text → v DB `authorPersonId`) |
| category | volitelné téma: pracovní podmínky, vztahy, odměňování, vedení, procesy, návrh, pochvala, jiné (⚠️ klíč `ODMENOVÁNÍ` s diakritikou) |
| message | povinný text |
| status | NEW → READ → RESOLVED |
| submittedAt | kdy přišla |
| adminNote | odpověď HR |
| *(příloha)* | formulář přílohu umožní, ⚠️ v datech pro ni pole není |

### Pravidla
- Poslat může každý. Číst a odpovídat jen HR.
- NEW → READ („Označit jako přečteno“), NEW/READ → RESOLVED („Odpovědět a označit jako vyřešeno“, odpověď volitelná). Z vyřešeného zpět nejde, odpověď nejde upravit.
- Dashboard HR: úkol „Přečti N nových zpráv“.
- ⚠️ **Odeslání je dnes simulované — zprávy se nikam neukládají.**
- ⚠️ Odpověď HR nemá cestu zpět k odesílateli (zaměstnanec nemá „moje zprávy“).

### Anonymita — co musí databáze dodržet (slib v aplikaci „anonymní nelze dohledat“)
- Anonymní zpráva **nesmí** mít ID člověka, e-mail, IP adresu, prohlížeč ani session — ani v lozích serveru (vypnout logování těla požadavku).
- Čas odeslání stačí zaokrouhlit na den (v 16 lidech jde přesný čas spárovat s přihlášením).
- Z přílohy odstranit metadata (autor, EXIF) a přejmenovat ji.
- Notifikace pro HR nesmí obsahovat odesílatele.
- **K rozhodnutí:** jak dostat odpověď k odesílateli — anonymní kód pro zobrazení odpovědi, nebo odpovědi jen u podepsaných zpráv.
- Text slibuje „vidí jen HR — ani admin bez HR role, ani team lead“ → pokud má platit, samostatné oprávnění na čtení schránky.

## Notifikace (`fb-notifications`, zvonek v hlavičce)
`recipientEmail` (⚠️ → v DB `recipientPersonId`), `title`, `body`, `href`, `createdAt`, `read`. Zvonek: max 15 nejnovějších, tečka u nepřečtených, kliknutím přečteno, „Označit vše jako přečtené“. Mazání ani retence nejsou.

| Událost | Komu |
|---|---|
| Rozhodnutí o dovolené | žadateli |
| Rozhodnutí o příspěvku na sport | žadateli (⚠️ odkaz na neexistující záložku Benefity) |
| Rozhodnutí o vzdělávacím budgetu | žadateli (⚠️ totéž) |
| Rozhodnutí o dokladu k proplacení | žadateli |
| Faktura OSVČ zaplacena | OSVČ |
| Návrh prémie / změny odměny od TL | ⚠️ natvrdo jednomu HR → všem HR |
| Rozhodnutí o návrhu TL | team leadovi |

**Dnes notifikaci nevytváří (k rozhodnutí):** nová zpráva ve schránce, nová žádost o dovolenou, nový doklad / žádost o sport / vzdělávání, nová směrnice, smlouva k podpisu, blížící se BOZP, nová akce. **E-mail ani Slack se neposílá** (knihovna na e-maily je nainstalovaná, ale nepoužitá).

## Firemní akce a sdílený Google Kalendář
**Zdrojem je HR portál.** HR zadává akce na Dashboardu v kartě „Kalendář akcí · správa“. Portál je automaticky zapisuje do sdíleného Google Kalendáře firmy, který mají všichni. Upravit nebo smazat akci jde jen v portálu a změna se do kalendáře propíše sama.
- `CompanyEvent`: typ (firemní akce / narozeniny / zavřená kancelář / jiné), název, datum, do (vícedenní), čas (prázdný = celý den), místo, poznámka, u narozenin kdo slaví, opakovat každý rok, stav zápisu (`sync`: odesílám / v kalendáři + `googleEventId`).
- Narozeniny: HR vybere člověka, datum se předvyplní z profilu a akce se opakuje každý rok.
- Sdílený kalendář (název + ID `…@group.calendar.google.com`) se nastavuje ozubeným kolečkem v kartě správy.
- Karta „Kalendář akcí“ na Dashboardu pro všechny: 4 nejbližší akce (u ročních nejbližší výskyt).
- Kód: `src/lib/company-events-client.ts`, `src/app/dashboard/EventsCard.tsx`.
- ⏳ **Ostrá verze:** po uložení server zavolá Google Calendar API (`events.insert` / `patch` / `delete`) přes service account s delegací ve Workspace, scope `calendar.events`. Celodenní akce = `start.date` / `end.date`, narozeniny = `RRULE:FREQ=YEARLY`, do `extendedProperties.private.portalId` id z portálu, `googleEventId` uložit do DB. Při chybě zůstane stav „odesílám“ a zkusí se znovu (fronta).
- Dřívější načítání z Google přes tajnou iCal adresu je zrušené (směr je teď portál → kalendář).
- Účast na akcích (RSVP) — kód existuje, nepoužívá se.

## Docházka, dovolená, absence — v portálu nejsou
**Rozhodnuto (HR, 12/2026):** dovolená, nemoc a ostatní absence se řeší **jen v TrackDecku**. Portál je **neobsahuje a s TrackDeckem není propojený vůbec** (ani absence, ani hodiny OSVČ).
- Odstraněno: `/time-off`, `/admin/leave-requests`, `/admin/leave-calendar` (Docházka firmy), záložka volna v Můj účet, automatický výpočet dovolené a nemoci ve výplatách, pole nárok dovolené u člověka.
- **Zůstává přes doklady (kap. 3):** neschopenku nahraje každý jako doklad; srážku za nemoc nebo neplacené volno zadá HR ručně za člověka (− položka ve výplatě).
- V Pravidlech zůstává jen text firemních pravidel (dovolená, nemoc) a orientační kalkulačka náhrady při nemoci.
- Zbytky v `mock-data.ts` (`DEMO_LEAVE_REQUESTS`, `DEMO_TEAM_LEAVES`, `annualLeaveDays`) se nikde nepoužívají — do databáze je nepřenášet.

## Dashboard — To do list (úkoly)
| Úkol | Podmínka | Kdo |
|---|---|---|
| Schval N dokladů k proplacení | čekající doklady (TL jen svůj tým) | HR, TL (⚠️ TL nemá kde schválit) |
| Přečti N nových zpráv ve schránce důvěry | zprávy ve stavu NEW | HR |
| Podepiš N smluv za firmu | smlouvy čekající na vedení | HR |
| Vyřeš N smluv, které končí | doba určitá ≤ 90 dní nebo už skončila | HR |
| N lidí má něco nesplněné | aspoň jeden problém, který řeší člověk sám | HR |
| Odsouhlas směrnici / N směrnic | chybí potvrzení povinné směrnice | všichni |
| Podepiš: {smlouva} | moje smlouva čeká na můj podpis | všichni |
| Projdi školení BOZP / vyprší za N dní | BOZP chybí, propadlo, nebo vyprší do 30 dní | všichni |

Kontakt na HR (karta v Novinkách od HR): první člověk s rolí HR, tlačítka **„Napiš na Slacku“** (přímá zpráva — potřebuje Slack ID člověka, bez něj otevře aplikaci Slack) a **„Zavolat“** (telefon HR). Sama HR kartu nevidí.

Další prvky: pozdrav podle denní doby, oslovení přezdívkou nebo 5. pádem, „Jsi s námi X“, odpočet faktury/výplaty, karty Lidé / Kalendář akcí / To do list (všechny úkoly na jednom místě, dřív „Čeká na tebe“ a „Novinky od HR“) + kontakt na HR. Bez částek peněz (lze otevřít před kýmkoli).
⚠️ Úkoly HR „doklady“ a „zprávy“ čtou ukázková data, ne aktuální stav — po vyřízení nezmizí.

## Pravidla (stránka v hlavičce)
Statický text (home office, dovolená, nemoc s kalkulačkou, lékař, pohřeb, fakturace) natvrdo v kódu, včetně jmen a kontaktů (`invoice@fourbros.cz`, Slack). → Rozhodnout, zda ho má upravovat HR (pak entita nebo směrnice). ⚠️ Píše „proplácí se ke 20.“, nastavení říká 18.

## Ostatní
- Hlídač nové verze: každých 30 s se ptá na verzi aplikace, při změně nabídne „načíst“.
- ⚠️ Přihlašovací stránka používá kód ze složky `intro-preview` — tu nejde smazat bez úpravy loginu.

## Chybějící API (dnes vše v prohlížeči nebo vůbec)
Schránka důvěry, notifikace, akce, nastavení (iCal, termíny), absence / žádosti, profil (dnes neukládá), založení člověka.
