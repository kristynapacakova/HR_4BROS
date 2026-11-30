'use client'

import { DEMO_TEAM } from './mock-data'

/** Jednatel, který za firmu podepisuje smlouvy — nastavuje HR v Smlouvy → Vizuál PDF → Údaje firmy. */
export interface Signatory { id: string; name: string; email: string }

const DESIGN_KEY = 'fourBros_contractDesign_v2'
export function loadSignatory(): Signatory | null {
  try {
    const d = JSON.parse(localStorage.getItem(DESIGN_KEY) ?? '{}') as { signatoryId?: string }
    const m = DEMO_TEAM.find(x => x.id === d.signatoryId)
    return m ? { id: m.id, name: m.name, email: m.email } : null
  } catch { return null }
}
