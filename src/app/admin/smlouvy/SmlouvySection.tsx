import { CONTRACT_TEMPLATES, DEMO_CONTRACTS } from '@/lib/mock-data'
import { complianceRows } from '@/lib/hr/compliance-rows'
import { ContractsClient } from './ContractsClient'

export async function SmlouvySection({ initialTab }: { initialTab?: string }) {
  const rows = await complianceRows()
  return <ContractsClient templates={CONTRACT_TEMPLATES} contracts={DEMO_CONTRACTS} complianceRows={rows} initialTab={initialTab} />
}
