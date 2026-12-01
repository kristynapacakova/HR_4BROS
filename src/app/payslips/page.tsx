import { auth } from '@/lib/auth'
import { redirect } from 'next/navigation'
import { AppShell } from '@/components/layout/AppShell'
import { payslipsFor, salaryInfoFor, demoTeamIdFor, ICO_MONTHLY_EXPENSES, getDemoUserById } from '@/lib/mock-data'
import { PayslipsClient } from './PayslipsClient'

export default async function PayslipsPage() {
  const session = await auth()
  if (!session?.user?.id) redirect('/login')

  const isAdmin = session.user.role === 'ADMIN'
  const isTL = session.user.role === 'TL'
  const user = getDemoUserById(session.user.id)
  // výplaty / faktury přihlášeného člověka (ne ukázkové Janovy)
  const myTeamId = demoTeamIdFor(session.user.email ?? '') ?? ''
  const pageTitle = 'Moje odměna'

  // Nájem kancelářského místa a občerstvení se liší člověk od člověka — bere se z jeho profilu.
  const icoExpenses = 'officeAmount' in user
    ? [
        { label: 'Nájem kancelářského místa', amount: user.officeAmount },
        { label: 'Občerstvení', amount: user.refreshAmount },
      ]
    : ICO_MONTHLY_EXPENSES

  return (
    <AppShell
      title={pageTitle}
      isAdmin={isAdmin}
      isTL={isTL}
      userName={session.user.name}
      userEmail={session.user.email}
      employmentType={user.employmentType}
    >
      <PayslipsClient
        payslips={payslipsFor(myTeamId)}
        salaryInfo={salaryInfoFor(myTeamId)}
        employmentType={user.employmentType ?? 'HPP'}
        pageTitle={pageTitle}
        employeeId={user.id}
        employeeName={user.name}
        icoExpenses={icoExpenses}
      />
    </AppShell>
  )
}
