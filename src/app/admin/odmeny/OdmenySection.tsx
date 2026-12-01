'use client'

import { useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { IconBanknote, IconContract, IconReceipt } from '@/components/BrandIcons'
import type { PayslipRow } from './OdmenyTabs'
import { OdmenyOverview } from './OdmenyOverview'
import { InvoiceOverview } from '../faktury/InvoiceOverview'
import { ExpenseAdmin } from '../vydaje/ExpenseAdmin'
import { PayScheduleSettings } from './PayScheduleSettings'
import { PayslipUploadAdmin } from './PayslipUploadAdmin'
import { OfficeInvoicesAdmin } from './OfficeInvoicesAdmin'
import { TeamBudgetsAdmin } from '@/components/TeamBudget'
import type { IcoInvoiceRecord, ExpenseRequest } from '@/lib/mock-data'

const SUB_TABS = [
  { id: 'odmeny', label: 'Přehled odměn', icon: IconBanknote },
  { id: 'pasky', label: 'Výplatní pásky', icon: IconContract },
  { id: 'faktury', label: 'Přehled faktur OSVČ', icon: IconContract },
  { id: 'kancelar', label: 'Faktury za kancelář', icon: IconReceipt },
  { id: 'doklady', label: 'Doklady a srážky', icon: IconReceipt },
  { id: 'budgety', label: 'Budgety týmů', icon: IconBanknote },
] as const
type SubTabId = typeof SUB_TABS[number]['id']

export function OdmenySection({
  payslipRows, icoEmployees, invoices, expenseRequests,
}: {
  payslipRows: PayslipRow[]
  icoEmployees: { id: string; name: string; email?: string }[]
  invoices: IcoInvoiceRecord[]
  expenseRequests: ExpenseRequest[]
}) {
  const searchParams = useSearchParams()
  const requestedSub = searchParams.get('sub')
  const initialSub = SUB_TABS.some(t => t.id === requestedSub) ? (requestedSub as SubTabId) : 'odmeny'
  const [sub, setSub] = useState<SubTabId>(initialSub)

  return (
    <div>
      <div className="flex flex-wrap gap-1 bg-white border border-[rgba(13,33,79,0.14)] p-1 mb-6 w-fit">
        {SUB_TABS.map(t => {
          const Icon = t.icon
          const active = sub === t.id
          return (
            <button
              key={t.id}
              onClick={() => setSub(t.id)}
              className={`flex items-center gap-2 px-3 py-1.5 text-xs font-medium transition-all whitespace-nowrap ${
                active ? 'bg-navy text-white' : 'text-slate-500 hover:text-navy'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          )
        })}
      </div>

      {sub === 'odmeny' && (
        <div className="space-y-4">
          <p className="text-sm text-slate-500">Přehled odměn po lidech za celý rok nebo vybraný měsíc (HPP, DPP, DPČ i OSVČ). U OSVČ je částka fakturace — čistá = hrubá.</p>
          <OdmenyOverview rows={payslipRows} />
        </div>
      )}

      {sub === 'pasky' && <PayslipUploadAdmin />}

      {sub === 'kancelar' && <OfficeInvoicesAdmin />}

      {sub === 'budgety' && <TeamBudgetsAdmin />}

      {sub === 'faktury' && (
        <div className="space-y-4">
          <p className="text-sm text-slate-500">
            Faktury OSVČ za odměnu (paušál a další položky). Faktury, které 4Bros vystavuje OSVČ za nájem kancelářského
            místa a občerstvení, jsou v záložce Faktury za kancelář. Stav plateb zatím nastavuje HR ručně přímo tady.
          </p>
          <PayScheduleSettings />
          <InvoiceOverview employees={icoEmployees} invoices={invoices} isHrReviewer />
        </div>
      )}

      {sub === 'doklady' && (
        <div className="space-y-4">
          <p className="text-sm text-slate-500">
            Doklady a neschopenky, které lidé nahráli v Moje odměna (náklady ke klientům, cestovné…), a srážky, které
            zadáváš ty (nemoc, neplacené volno). Po schválení se částka přičte (+) nebo odečte (−) v odměně / faktuře za daný měsíc.
          </p>
          <ExpenseAdmin seedRequests={expenseRequests} />
        </div>
      )}
    </div>
  )
}
