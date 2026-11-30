import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import { AppShell } from '@/components/layout/AppShell'
import { getDemoUserById } from '@/lib/mock-data'
import { AnimPreview } from './AnimPreview'

// Jen lokální náhled animací pro Dashboard — nepushuje se.
export default async function DashboardAnimationsPreview() {
  const session = await auth()
  if (!session?.user?.id) redirect('/login')
  const user = getDemoUserById(session.user.id)
  return (
    <AppShell title="Dashboard · animace" isAdmin={session.user.role === 'ADMIN'} isTL={session.user.role === 'TL'} userName={session.user.name} userEmail={session.user.email} employmentType={user.employmentType}>
      <div className="space-y-5">
        <div>
          <p className="kicker text-violet">Náhled</p>
          <h1 className="font-headline text-navy text-[30px]" style={{ fontWeight: 600 }}>Animace pro Dashboard</h1>
          <p className="text-navy/60 text-sm mt-1">Každou můžeš přehrát znovu. Vyber, které chceš do Dashboardu.</p>
        </div>
        <AnimPreview />
      </div>
    </AppShell>
  )
}
