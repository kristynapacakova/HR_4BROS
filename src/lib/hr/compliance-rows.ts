import { getHrSource } from './source'
import { complianceOf } from './model'
import type { ComplianceRow } from '@/app/admin/plneni/ComplianceClient'

/** Řádky Přehledu plnění (smlouvy, směrnice, BOZP) — počítá server, zobrazuje Smlouvy → Přehled plnění. */
export async function complianceRows(): Promise<ComplianceRow[]> {
  const src = getHrSource()
  const [people, contracts, directives, acknowledgements, bozp] = await Promise.all([
    src.people(), src.contracts(), src.directives(), src.acknowledgements(), src.bozpTrainings(),
  ])
  const iso = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null)
  return people.map(p => {
    const c = complianceOf(p, { contracts, directives, acknowledgements, bozp })
    return {
      id: p.id,
      contract: { state: c.contract.state, endsAt: iso(c.contract.endsAt), daysLeft: c.contract.daysLeft, template: c.contract.contract?.templateName ?? null },
      directives: { required: c.directives.required, acknowledged: c.directives.acknowledged, missing: c.directives.missing.map(d => d.title.replace(/^Směrnice č\. [^—]+— /, '')) },
      bozp: { state: c.bozp.state, validUntil: iso(c.bozp.validUntil), daysLeft: c.bozp.daysLeft, required: c.bozpRequired },
      issues: c.issues,
    }
  })
}
