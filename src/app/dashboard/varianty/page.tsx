import Link from 'next/link'
import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import { AppShell } from '@/components/layout/AppShell'
import {
  DEMO_TEAM, DEMO_TEAM_LEAVES, DEMO_EMPLOYEES, DEMO_EXPENSE_REQUESTS, DEMO_FEEDBACK, DEMO_CONTRACTS,
  DEMO_DIRECTIVES, DEMO_PAYSLIPS, DEMO_ASSETS, DEMO_ICO_INVOICES, DEMO_BENEFIT_SELECTION, getDemoUserById, demoTeamIdFor,
} from '@/lib/mock-data'
import { computePayNext } from '@/lib/pay-schedule'
import { DashboardGreeting } from '../DashboardGreeting'
import { EventsCard } from '../EventsCard'
import { Todos, Today, People, Shortcuts, HrQueue, type DashData } from './blocks'
import { ConceptBento, ConceptHero, ConceptBoard, type HeroStrip } from './concepts'

const MONTHS = ['leden', 'únor', 'březen', 'duben', 'květen', 'červen', 'červenec', 'srpen', 'září', 'říjen', 'listopad', 'prosinec']
const MONTHS_GEN = ['ledna', 'února', 'března', 'dubna', 'května', 'června', 'července', 'srpna', 'září', 'října', 'listopadu', 'prosince']

function tenureText(startDate: Date): string {
  const now = new Date()
  const months = (now.getFullYear() - startDate.getFullYear()) * 12 + (now.getMonth() - startDate.getMonth())
  if (months < 1) return 'méně než měsíc'
  if (months < 12) return `${months} ${months === 1 ? 'měsíc' : months < 5 ? 'měsíce' : 'měsíců'}`
  const years = Math.floor(months / 12)
  const rem = months % 12
  const yr = `${years} ${years === 1 ? 'rok' : years < 5 ? 'roky' : 'let'}`
  return rem === 0 ? yr : `${yr} a ${rem} ${rem === 1 ? 'měsíc' : rem < 5 ? 'měsíce' : 'měsíců'}`
}

export default async function DashboardVariantsPage({ searchParams }: { searchParams: { v?: string; p?: string } }) {
  const session = await auth()
  if (!session?.user?.id) redirect('/login')
  const v = (searchParams.v ?? '1').toUpperCase()

  const isAdmin = session.user.role === 'ADMIN'
  const isTL = session.user.role === 'TL'
  const user = getDemoUserById(session.user.id)
  const meId = demoTeamIdFor(session.user.email ?? '')
  const startDate = user.startDate || new Date('2024-01-15')
  const today = new Date(); today.setHours(0, 0, 0, 0)

  // ── Dnes ve firmě (celá firma, vidí každý) ──
  const outToday = DEMO_TEAM_LEAVES.filter(l => {
    const s = new Date(l.startDate); s.setHours(0, 0, 0, 0)
    const e = new Date(l.endDate); e.setHours(0, 0, 0, 0)
    return l.status === 'APPROVED' && today >= s && today <= e
  })
  const idByName = (n: string) => DEMO_TEAM.find(m => m.name === n)?.id
  const ho = outToday.filter(l => l.type === 'HOMEOFFICE').map(l => idByName(l.userName)).filter(Boolean) as string[]
  const off = outToday.filter(l => l.type !== 'HOMEOFFICE').map(l => ({ id: idByName(l.userName)!, type: l.type })).filter(o => o.id)

  // ── Úkoly pro mě ──
  const todos: DashData['todos'] = []
  const toAck = DEMO_DIRECTIVES.filter(d => d.mustAcknowledge && !d.acknowledgements.some(a => a.employeeId === session.user.id))
  if (toAck.length) todos.push({ id: 'dir', label: toAck.length === 1 ? `Odsouhlas směrnici „${toAck[0].title}“` : `Odsouhlas ${toAck.length} směrnice`, hint: 'Přečti a potvrď, že o nich víš', href: '/smernice' })
  const toSign = DEMO_CONTRACTS.filter(c => c.status === 'PENDING_EMPLOYEE' && (c.employeeId === session.user.id || c.employeeName === user.name))
  toSign.forEach(c => todos.push({ id: c.id, label: `Podepiš: ${c.templateName}`, hint: 'Smlouva čeká na tvůj podpis', href: '/profile?tab=dokumenty' }))

  // ── Lidé ──
  const birthdays = DEMO_TEAM.flatMap(m => {
    if (!m.birthday) return []
    const b = new Date(m.birthday)
    let next = new Date(today.getFullYear(), b.getMonth(), b.getDate())
    if (next < today) next = new Date(today.getFullYear() + 1, b.getMonth(), b.getDate())
    const inDays = Math.round((next.getTime() - today.getTime()) / 86400000)
    return inDays <= 30 ? [{ id: m.id, inDays, date: `${b.getDate()}. ${MONTHS_GEN[b.getMonth()]}` }] : []
  }).sort((a, b) => a.inDays - b.inDays)
  const byStart = [...DEMO_TEAM].sort((a, b) => b.startDate.getTime() - a.startDate.getTime())
  const recent = byStart.filter(m => today.getTime() - m.startDate.getTime() < 183 * 86400000)
  const newcomers = (recent.length ? recent : byStart.slice(0, 2)).slice(0, 3)
    .map(m => ({ id: m.id, since: `${m.startDate.getDate()}. ${m.startDate.getMonth() + 1}.` }))

  // ── Zkratky ──
  const lastPay = DEMO_PAYSLIPS.find(p => !p.planned)
  const myDirs = DEMO_DIRECTIVES.filter(d => d.mustAcknowledge)

  const isIco = user.employmentType === 'ICO'
  const myInv = DEMO_ICO_INVOICES.find(i => i.employeeId === session.user.id && i.salaryAmount > 0)
  const pay: DashData['pay'] = isIco
    ? myInv ? { kind: 'ICO', amount: `${(myInv.salaryAmount + myInv.officeAmount + myInv.refreshAmount + myInv.otherAmount).toLocaleString('cs-CZ')} Kč`, label: `faktura za ${MONTHS[myInv.month - 1]} ${myInv.year}` } : undefined
    : lastPay ? { kind: 'HPP', amount: `${lastPay.netAmount.toLocaleString('cs-CZ')} Kč`, label: `čistá mzda · ${MONTHS[lastPay.month - 1]} ${lastPay.year}` } : undefined
  const benefitRaw = DEMO_BENEFIT_SELECTION[session.user.id]
  const benefit = benefitRaw === 'MULTISPORT' ? 'MultiSport' : benefitRaw === 'SPORT_CONTRIBUTION' ? 'Příspěvek na sport' : null

  // Pracovní výročí v příštích 30 dnech
  const anniversaries = DEMO_TEAM.flatMap(m => {
    const sd = m.startDate
    let next = new Date(today.getFullYear(), sd.getMonth(), sd.getDate())
    if (next < today) next = new Date(today.getFullYear() + 1, sd.getMonth(), sd.getDate())
    const years = next.getFullYear() - sd.getFullYear()
    const inDays = Math.round((next.getTime() - today.getTime()) / 86400000)
    return years >= 1 && inDays <= 30 ? [{ id: m.id, years, inDays, date: `${sd.getDate()}. ${MONTHS_GEN[sd.getMonth()]}` }] : []
  }).sort((a, b) => a.inDays - b.inDays)

  // Můj tým (oddělení) — bez mě
  const myDept = user.department
  const myTeam = myDept ? { name: myDept, ids: DEMO_TEAM.filter(m => m.department === myDept && m.id !== meId).map(m => m.id) } : undefined

  // Kdy přijdou peníze — výchozí termíny; Dashboard je v prohlížeči přepočítá podle nastavení HR
  const payNext = computePayNext(isIco)

  const data: DashData = {
    pay,
    benefit,
    isAdmin,
    meId,
    todos,
    today: { inOffice: Math.max(0, DEMO_TEAM.length - ho.length - off.length), total: DEMO_TEAM.length, ho, off },
    birthdays,
    newcomers,
    anniversaries,
    myTeam,
    payNext,
    isIco,
    news: [...DEMO_DIRECTIVES].sort((a, b) => b.publishedAt.getTime() - a.publishedAt.getTime()).slice(0, 3).map(d => ({
      id: d.id, title: d.title.replace(/^Směrnice č\. [^—]+— /, ''), category: d.category,
      date: `${d.publishedAt.getDate()}. ${d.publishedAt.getMonth() + 1}. ${d.publishedAt.getFullYear()}`,
      mine: d.mustAcknowledge && !d.acknowledgements.some(a => a.employeeId === session.user.id),
    })),
    hrContact: (() => { const h = DEMO_TEAM.find(m => m.role === 'ADMIN'); return h ? { id: h.id, email: h.email } : undefined })(),
    shortcuts: {
      lastPay: lastPay ? `${lastPay.netAmount.toLocaleString('cs-CZ')} Kč` : null,
      lastPayLabel: lastPay ? `${MONTHS[lastPay.month - 1]} ${lastPay.year}` : null,
      assets: DEMO_ASSETS.filter(a => a.assignedTo === session.user.id).length,
      dirAcked: myDirs.length - toAck.length,
      dirTotal: myDirs.length,
    },
    hr: isAdmin || isTL ? {
      feedbackNew: isAdmin ? DEMO_FEEDBACK.filter(f => f.status === 'NEW').length : 0,
      contractsToSign: isAdmin ? DEMO_CONTRACTS.filter(c => c.status === 'PENDING_MANAGEMENT').length : 0,
      expensesPending: DEMO_EXPENSE_REQUESTS.filter(r => r.status === 'PENDING').length,
      expiring: isAdmin ? DEMO_EMPLOYEES.filter(e => e.contractTermType === 'URCITA' && e.contractEndDate && (e.contractEndDate.getTime() - today.getTime()) / 86400000 <= 90 && e.contractEndDate >= today).length : 0,
    } : undefined,
  }

  const teamBirthdays = DEMO_TEAM.map(m => ({ id: m.id, name: m.name, birthday: m.birthday }))
  const greeting = (
    <DashboardGreeting
      name={(user?.name || session.user.email || '').split(' ')[0]}
      initial={(user?.name || session.user.email || '?')[0]?.toUpperCase()}
      teamMemberId={meId}
      position={user?.position || undefined}
      department={user?.department || undefined}
      tenure={tenureText(startDate)}
      startDate={startDate.toISOString()}
    />
  )
  const firstName = (user?.name || '').split(' ')[0]
  const dateLabel = today.toLocaleDateString('cs-CZ', { weekday: 'long', day: 'numeric', month: 'long' })

  return (
    <AppShell title="Dashboard" isAdmin={isAdmin} isTL={isTL} userName={session.user.name} userEmail={session.user.email} employmentType={user.employmentType}>
      {/* přepínač variant — jen lokální náhled */}
      <div className="flex items-center gap-1 mb-5 text-sm">
        <span className="kicker text-navy/45 mr-2">Varianta</span>
        {[
          { k: '1', l: '1 · bento' },
          { k: '2', l: '2 · hlavička s úkoly' },
          { k: '3', l: '3 · nástěnka' },
          { k: 'A', l: 'A' }, { k: 'B', l: 'B' }, { k: 'C', l: 'C' },
        ].map(o => (
          <Link key={o.k} href={`/dashboard/varianty?v=${o.k}`} className={`px-3 py-1.5 font-semibold border ${v === o.k ? 'bg-navy text-white border-navy' : 'bg-white text-navy border-[rgba(13,33,79,0.14)] hover:border-navy'}`}>{o.l}</Link>
        ))}
        <Link href="/dashboard" className="ml-2 px-3 py-1.5 text-navy/55 hover:text-navy">současný →</Link>
      </div>

      {['1', '2', '3'].includes(v) && (() => {
        const me = { firstName, initial: firstName[0] ?? '?', position: user?.position || undefined, department: user?.department || undefined, tenure: tenureText(startDate) }
        const events = <EventsCard teamBirthdays={teamBirthdays} isAdmin={isAdmin} />
        return v === '1' ? <ConceptBento data={data} me={me} events={events} />
          : v === '2' ? (
            <>
              <div className="flex items-center gap-1 mb-4 text-sm">
                <span className="kicker text-navy/45 mr-2">Pruh v hlavičce</span>
                {[{ k: 'tym', l: 'a · tvůj tým' }, { k: 'mesic', l: 'b · tento měsíc' }, { k: 'penize', l: 'c · kdy přijdou peníze' }, { k: 'akce', l: 'd · nejbližší akce' }].map(o => (
                  <Link key={o.k} href={`/dashboard/varianty?v=2&p=${o.k}`} className={`px-3 py-1 font-semibold border ${(searchParams.p ?? 'tym') === o.k ? 'bg-violet text-white border-violet' : 'bg-white text-navy border-[rgba(13,33,79,0.14)] hover:border-navy'}`}>{o.l}</Link>
                ))}
              </div>
              <ConceptHero data={data} me={me} events={events} strip={(['tym', 'mesic', 'penize', 'akce'].includes(searchParams.p ?? '') ? searchParams.p : 'tym') as HeroStrip} />
            </>
          )
          : <ConceptBoard data={data} me={me} events={events} />
      })()}

      {v === 'A' && (
        <div className="space-y-5">
          {greeting}
          <HrQueue data={data} />
          <Todos data={data} />
          <Shortcuts data={data} />
          <Today data={data} />
          <div className="grid lg:grid-cols-2 gap-5 items-start">
            <People data={data} />
            <EventsCard teamBirthdays={teamBirthdays} isAdmin={isAdmin} />
          </div>
        </div>
      )}

      {v === 'B' && (
        <div className="space-y-5">
          {greeting}
          <HrQueue data={data} />
          <div className="grid lg:grid-cols-3 gap-5 items-start">
            <div className="lg:col-span-2 space-y-5">
              <Todos data={data} />
              <Today data={data} />
              <EventsCard teamBirthdays={teamBirthdays} isAdmin={isAdmin} />
            </div>
            <div className="space-y-5">
              <People data={data} />
              <Shortcuts data={data} vertical />
            </div>
          </div>
        </div>
      )}

      {v === 'C' && (
        <div className="space-y-5">
          {/* štíhlá navy hlavička s dnešními čísly místo velkého uvítání */}
          <section className="relative bg-navy text-white px-6 py-5 overflow-hidden">
            <div className="flex flex-wrap items-end justify-between gap-6">
              <div>
                <p className="kicker text-gold capitalize">{dateLabel}</p>
                <h2 className="font-headline text-[30px] leading-tight mt-1" style={{ fontWeight: 600 }}>Ahoj {firstName}, tady je tvůj den.</h2>
              </div>
              <div className="flex gap-6">
                {[
                  { n: data.today.inOffice, l: 'v kanceláři', c: 'bg-mint' },
                  { n: ho.length, l: 'home office', c: 'bg-violet' },
                  { n: off.length, l: 'mimo', c: 'bg-gold' },
                ].map(s => (
                  <div key={s.l}>
                    <p className="font-headline text-[28px] leading-none" style={{ fontWeight: 600 }}>{s.n}</p>
                    <p className="text-[11px] text-white/60 mt-1 flex items-center gap-1.5"><span className={`w-2 h-2 ${s.c}`} />{s.l}</p>
                  </div>
                ))}
              </div>
            </div>
          </section>
          <HrQueue data={data} />
          <div className="grid lg:grid-cols-3 gap-5 items-start">
            <Todos data={data} compact />
            <People data={data} />
            <Shortcuts data={data} vertical />
          </div>
          <Today data={data} />
          <EventsCard teamBirthdays={teamBirthdays} isAdmin={isAdmin} />
        </div>
      )}
    </AppShell>
  )
}
