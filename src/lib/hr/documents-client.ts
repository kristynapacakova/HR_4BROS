'use client'

import { lastPayChangeOf } from '@/lib/pay-client'
import { DEMO_SALARY_CHANGES, DEMO_TEAM, SALARY_HISTORY, type PersonRecord } from '../mock-data'
import { useStoredContracts, type StoredContract } from '../contract-file-client'
import { useFlowContracts, flowAsStored } from '../contract-flow-client'
import { useAssets, assetsOf } from '../asset-client'
import { usePersonOverrides } from '@/components/OfficeInvoices'
import { loadSalaryChanges } from '../salary-change-client'
import { personDocState, kindState, DOC_KINDS, type DocContext, type DocKind } from './documents'

/** Poslední změna mzdy k dnešku (historie mezd + schválené změny) — od ní musí platit nový mzdový výměr. */
export function lastSalaryChangeOf(personId: string, now = new Date()): string | null {
  const key = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  const hist = (SALARY_HISTORY[personId] ?? []).filter(h => h.from <= key)
  let last = hist.length ? `${hist[hist.length - 1].from}-01` : null
  let approved: { effectiveYear: number; effectiveMonth: number; employeeId: string; status: string }[] = []
  try { approved = loadSalaryChanges(DEMO_SALARY_CHANGES) } catch { /* server */ }
  for (const c of approved) {
    if (c.status !== 'APPROVED') continue
    const pid = DEMO_TEAM.some(m => m.id === c.employeeId) ? c.employeeId : null
    if (pid !== personId) continue
    const d = `${c.effectiveYear}-${String(c.effectiveMonth).padStart(2, '0')}-01`
    if (d.slice(0, 7) <= key && (!last || d > last)) last = d
  }
  // změny odměny zadané HR v Admin → Uživatelé
  let fromPay: string | null = null
  try { fromPay = lastPayChangeOf(personId, now) } catch { /* server */ }
  if (fromPay && (!last || fromPay > last)) last = fromPay
  return last
}

/** Všechny dokumenty + kontext pravidel živě (nahrané soubory, smlouvy ze šablony, majetek, částky, mzdy). */
export function useDocuments() {
  const uploaded = useStoredContracts()
  const flow = useFlowContracts()
  const assets = useAssets()
  const overrides = usePersonOverrides()
  const all: StoredContract[] = [...uploaded, ...flow.map(flowAsStored).filter((x): x is StoredContract => !!x)]

  const docsOf = (personId: string, withArchived = false) => all.filter(c => c.personId === personId && (withArchived || !c.archivedAt))
  const ctxOf = (m: PersonRecord): DocContext => {
    const o = overrides[m.id]
    return {
      employmentType: m.employmentType,
      officeAmount: o?.officeAmount !== undefined ? o.officeAmount : m.officeAmount,
      assetCount: assetsOf(assets, m.id).length,
      lastSalaryChange: m.employmentType === 'HPP' ? lastSalaryChangeOf(m.id) : null,
    }
  }
  const stateOf = (m: PersonRecord) => personDocState(docsOf(m.id), ctxOf(m))
  const kindOf = (m: PersonRecord, k: DocKind) => kindState(k, docsOf(m.id), ctxOf(m))
  return { all, flow, assets, docsOf, ctxOf, stateOf, kindOf, kinds: DOC_KINDS }
}
