/**
 * PRAVIDLA POVINNÝCH DOKUMENTŮ — jediný zdroj pro Přehled smluv, Přehled plnění i Dashboard.
 * Čisté funkce bez úložiště (DB-agnostické): vstupem jsou dokumenty člověka a kontext, výstupem stav.
 *
 * Povinné podle typu spolupráce:
 *   HPP     smlouva, mzdový výměr, předávací protokol*, GDPR
 *   IČO     smlouva o poskytování služeb, nájem kanceláře**, zpracovatelská smlouva, předávací protokol*, GDPR
 *   DPP/DPČ dohoda, předávací protokol*, GDPR
 *   *  předávací protokol jen pokud má člověk přidělený majetek (Admin → Majetek)
 *   ** nájem kanceláře jen pokud má v Admin → Uživatelé vyplněnou částku za kancelář (remote = netýká se)
 * Mzdový výměr musí být podepsaný NEJDŘÍV v den poslední změny mzdy — jinak „nový výměr“ (chybí).
 * Archivované dokumenty se nepočítají.
 */

export type DocKindKey = 'main' | 'wage' | 'office' | 'dpa' | 'handover' | 'gdpr'
export interface DocKind { key: DocKindKey; label: string; type: string; name: (employmentType: string) => string }
/** dokument v libovolném úložišti (nahraný soubor i smlouva ze šablony) */
export interface DocLike { type: string; status: 'SIGNED' | 'UNSIGNED'; signedAt: string | null; uploadedAt: string; archivedAt?: string | null }
export interface DocContext {
  employmentType: string
  /** částka za kancelář (Kč/měs) — 0 / null = remote, nájem se netýká */
  officeAmount: number | null
  /** kolik kusů majetku má přiděleno */
  assetCount: number
  /** poslední změna mzdy (ISO datum), pro HPP */
  lastSalaryChange: string | null
}
export type KindState = 'na' | 'missing' | 'outdated' | 'waiting' | 'ok'
export type PersonDocState = 'ok' | 'waiting' | 'missing'

export const TYPE_SHORT: Record<string, string> = { HPP: 'HPP', DPP: 'DPP', DPC: 'DPČ', ICO: 'IČO' }
const MAIN_NAME: Record<string, string> = { HPP: 'Pracovní smlouva (HPP)', DPP: 'Dohoda o provedení práce', DPC: 'Dohoda o pracovní činnosti', ICO: 'Smlouva o poskytování služeb' }

export const DOC_KINDS: DocKind[] = [
  { key: 'main', label: 'Smlouva', type: '', name: et => MAIN_NAME[et] ?? 'Smlouva' },
  { key: 'wage', label: 'Mzdový výměr', type: 'Mzdový výměr', name: () => 'Mzdový výměr' },
  { key: 'office', label: 'Nájem kanceláře', type: 'Nájem kanceláře', name: () => 'Smlouva o nájmu kancelářského místa' },
  { key: 'dpa', label: 'Zpracovatelská', type: 'Zpracovatelská', name: () => 'Zpracovatelská smlouva' },
  { key: 'handover', label: 'Předávací protokol', type: 'Předávací protokol', name: () => 'Předávací protokol' },
  { key: 'gdpr', label: 'GDPR', type: 'GDPR', name: () => 'Souhlas se zpracováním osobních údajů' },
]
export const REQUIRED_BY_TYPE: Record<string, DocKindKey[]> = {
  HPP: ['main', 'wage', 'handover', 'gdpr'],
  ICO: ['main', 'office', 'dpa', 'handover', 'gdpr'],
  DPP: ['main', 'handover', 'gdpr'],
  DPC: ['main', 'handover', 'gdpr'],
}

export const kindType = (k: DocKind, et: string) => (k.key === 'main' ? TYPE_SHORT[et] ?? 'Jiné' : k.type)
export const matchKind = (k: DocKind) => (d: DocLike) => (k.key === 'main' ? ['HPP', 'DPP', 'DPČ', 'IČO'].includes(d.type) : d.type === k.type)
export const isRequiredDocType = (d: DocLike) => DOC_KINDS.some(k => matchKind(k)(d))
const active = (d: DocLike) => !d.archivedAt

/** Které druhy dokumentů člověk musí mít. */
export function requiredKinds(ctx: DocContext): DocKind[] {
  const keys = REQUIRED_BY_TYPE[ctx.employmentType] ?? ['main', 'gdpr']
  return DOC_KINDS.filter(k => keys.includes(k.key)
    && !(k.key === 'office' && !(ctx.officeAmount && ctx.officeAmount > 0))
    && !(k.key === 'handover' && ctx.assetCount === 0))
}

/** Stav jednoho druhu dokumentu. */
export function kindState(k: DocKind, docs: DocLike[], ctx: DocContext): KindState {
  if (!requiredKinds(ctx).some(r => r.key === k.key)) return 'na'
  const items = docs.filter(active).filter(matchKind(k))
  if (!items.length) return 'missing'
  if (k.key === 'wage' && ctx.lastSalaryChange) {
    const covering = items.some(d => (d.signedAt ?? d.uploadedAt.slice(0, 10)) >= ctx.lastSalaryChange!.slice(0, 10) || d.status === 'UNSIGNED')
    if (!covering) return 'outdated'
  }
  return items.some(d => d.status === 'UNSIGNED') ? 'waiting' : 'ok'
}

/** Celkový stav člověka: chybí (i zastaralý výměr) → čeká na podpis → v pořádku. */
export function personDocState(docs: DocLike[], ctx: DocContext): { state: PersonDocState; missing: string[]; waiting: number } {
  const states = DOC_KINDS.map(k => ({ k, s: kindState(k, docs, ctx) }))
  const missing = states.filter(x => x.s === 'missing' || x.s === 'outdated').map(x => (x.s === 'outdated' ? 'nový mzdový výměr' : x.k.label))
  const waiting = docs.filter(active).filter(d => d.status === 'UNSIGNED').length
  return { state: missing.length ? 'missing' : waiting ? 'waiting' : 'ok', missing, waiting }
}
