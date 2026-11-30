'use client'

import { useEffect, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { DEMO_TEAM } from '@/lib/mock-data'
import { Avatar, personView, plural, useProfiles } from '@/app/team/teamPeople'
import { IconContract, IconBook, IconUser, IconShield, IconBanknote, IconLaptop, IconHeart, IconTeam } from '@/components/BrandIcons'

export interface DashData {
  isAdmin: boolean
  meId?: string
  todos: { id: string; label: string; hint: string; href: string }[]
  today: { inOffice: number; total: number; ho: string[]; off: { id: string; type: string }[] }
  birthdays: { id: string; inDays: number; date: string }[]
  newcomers: { id: string; since: string }[]
  anniversaries?: { id: string; years: number; inDays: number; date: string }[]
  myTeam?: { name: string; ids: string[] }
  news?: { id: string; title: string; category: string; date: string; mine: boolean }[]
  hrContact?: { id: string; email: string }
  isIco?: boolean
  payNext?: { title: string; sub: string; inDays: number; dateLabel: string }
  shortcuts: { lastPay: string | null; lastPayLabel: string | null; assets: number; dirAcked: number; dirTotal: number }
  hr?: { feedbackNew: number; contractsToSign: number; expensesPending: number; expiring: number }
  pay?: { kind: 'HPP' | 'ICO'; amount: string; label: string }
  benefit?: string | null
}

export const OFF_LABEL: Record<string, string> = { ANNUAL: 'dovolená', SICK: 'nemoc', PERSONAL: 'volno', LEKAR: 'lékař' }

export function usePeople() {
  const profiles = useProfiles()
  return (id: string) => {
    const m = DEMO_TEAM.find(x => x.id === id)!
    return personView(m, profiles[m.id])
  }
}

export function Card({ title, action, children, className = '' }: { title: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`bg-white border border-[rgba(13,33,79,0.14)] p-6 ${className}`}>
      <div className="flex items-baseline justify-between gap-4 mb-4">
        <h3 className="font-headline text-navy text-[18px]" style={{ fontWeight: 600 }}>{title}</h3>
        {action}
      </div>
      {children}
    </section>
  )
}

/* ── Čeká na tebe — úkoly s prokliky (server + kontrola fotky a BOZP z prohlížeče) ── */
export function Todos({ data, compact }: { data: DashData; compact?: boolean }) {
  const [extra, setExtra] = useState<DashData['todos']>([])
  const profiles = useProfiles()
  useEffect(() => {
    const list: DashData['todos'] = []
    if (data.meId && !profiles[data.meId]?.photo) list.push({ id: 'photo', label: 'Nahraj svou fotku', hint: 'Ať tě kolegové poznají v Týmu', href: '/profile' })
    let bozp: string | null = null
    try { bozp = localStorage.getItem('fb-bozp-last-done') } catch { /* noop */ }
    const overdue = !bozp || new Date(bozp).getTime() + 365 * 86400000 < Date.now()
    if (overdue) list.push({ id: 'bozp', label: 'Projdi školení BOZP', hint: 'Jednou ročně, zabere pár minut', href: '/profile' })
    setExtra(list)
  }, [data.meId, profiles])
  const todos = [...data.todos, ...extra]

  return (
    <Card
      title="Čeká na tebe"
      action={<span className="text-sm text-navy/50">{todos.length ? `${todos.length} ${plural(todos.length, 'úkol', 'úkoly', 'úkolů')}` : ''}</span>}
    >
      {todos.length === 0 ? (
        <div className="flex items-center gap-3 py-2">
          <span className="w-9 h-9 bg-mint flex items-center justify-center text-navy font-bold">✓</span>
          <p className="text-navy font-semibold">Máš hotovo, díky!</p>
        </div>
      ) : (
        <ul className={compact ? 'space-y-1' : 'divide-y divide-[rgba(13,33,79,0.08)]'}>
          {todos.map((t, i) => (
            <li key={t.id}>
              <Link href={t.href} className={`group flex items-center gap-4 ${compact ? 'py-2' : 'py-3'}`} style={{ animation: `fb-rise .45s cubic-bezier(.16,1,.3,1) ${i * 60}ms backwards` }}>
                <span className="w-5 h-5 border-2 border-navy/30 flex-shrink-0 group-hover:border-violet transition-colors" />
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-semibold text-navy group-hover:text-violet transition-colors">{t.label}</span>
                  {!compact && <span className="block text-xs text-navy/55">{t.hint}</span>}
                </span>
                <span className="text-navy/30 group-hover:text-violet transition-colors">→</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

/* ── Dnes ve firmě — jeden pruh čísel + kdo chybí ── */
export function Today({ data, vertical }: { data: DashData; vertical?: boolean }) {
  const person = usePeople()
  const { inOffice, total, ho, off } = data.today
  const pct = (n: number) => (total ? (n / total) * 100 : 0)
  return (
    <Card title="Dnes ve firmě" action={<span className="text-sm text-navy/50">{total} lidí</span>}>
      {/* poměrový pruh */}
      <div className="flex h-3 mb-4" aria-hidden="true">
        <span className="bg-mint" style={{ width: `${pct(inOffice)}%` }} />
        <span className="bg-violet" style={{ width: `${pct(ho.length)}%` }} />
        <span className="bg-gold" style={{ width: `${pct(off.length)}%` }} />
      </div>
      <div className={`grid ${vertical ? 'grid-cols-1 gap-3' : 'grid-cols-3 gap-6'}`}>
        <div>
          <p className="font-headline text-navy text-[28px] leading-none" style={{ fontWeight: 600 }}>{inOffice}</p>
          <p className="text-xs text-navy/55 mt-1 flex items-center gap-1.5"><span className="w-2 h-2 bg-mint" />v kanceláři</p>
        </div>
        <div>
          <p className="font-headline text-navy text-[28px] leading-none" style={{ fontWeight: 600 }}>{ho.length}</p>
          <p className="text-xs text-navy/55 mt-1 flex items-center gap-1.5"><span className="w-2 h-2 bg-violet" />home office</p>
          <div className="flex flex-wrap gap-1.5 mt-2">
            {ho.map(id => { const p = person(id); return (
              <Link key={id} href={`/team/${id}`} title={p.name} className="flex items-center gap-1.5 pr-2 border border-[rgba(13,33,79,0.12)] hover:border-navy">
                <Avatar p={p} size={22} fontSize={9} /><span className="text-[11px] font-semibold text-navy">{p.name.split(' ')[0]}</span>
              </Link>
            ) })}
          </div>
        </div>
        <div>
          <p className="font-headline text-navy text-[28px] leading-none" style={{ fontWeight: 600 }}>{off.length}</p>
          <p className="text-xs text-navy/55 mt-1 flex items-center gap-1.5"><span className="w-2 h-2 bg-gold" />mimo (OFF)</p>
          <div className="flex flex-wrap gap-1.5 mt-2">
            {off.map(o => { const p = person(o.id); return (
              <Link key={o.id} href={`/team/${o.id}`} title={`${p.name} — ${OFF_LABEL[o.type] ?? 'mimo'}`} className="flex items-center gap-1.5 pr-2 border border-[rgba(13,33,79,0.12)] hover:border-navy">
                <Avatar p={p} size={22} fontSize={9} /><span className="text-[11px] font-semibold text-navy">{p.name.split(' ')[0]}</span>
                <span className="text-[10px] text-navy/45">{OFF_LABEL[o.type] ?? ''}</span>
              </Link>
            ) })}
          </div>
        </div>
      </div>
    </Card>
  )
}

/* ── Lidé — kdo slaví a kdo je nový ── */
export function People({ data }: { data: DashData }) {
  const person = usePeople()
  return (
    <Card title="Lidé" action={<Link href="/team" className="text-sm font-semibold text-navy/60 hover:text-violet">Celý tým →</Link>}>
      <p className="kicker text-navy/50 mb-2">Brzy slaví</p>
      {data.birthdays.length === 0 && <p className="text-sm text-navy/55 mb-4">Příští měsíc nikdo neslaví.</p>}
      <ul className="space-y-2 mb-5">
        {data.birthdays.map(b => { const p = person(b.id); return (
          <li key={b.id}>
            <Link href={`/team/${b.id}`} className="flex items-center gap-3 group">
              <Avatar p={p} size={32} fontSize={11} />
              <span className="flex-1 text-sm font-semibold text-navy group-hover:text-violet">{p.name}</span>
              <span className={`text-xs ${b.inDays <= 2 ? 'bg-gold text-navy font-bold px-1.5' : 'text-navy/55'}`}>{b.inDays === 0 ? 'dnes!' : `za ${b.inDays} ${plural(b.inDays, 'den', 'dny', 'dní')}`}</span>
            </Link>
          </li>
        ) })}
      </ul>
      <p className="kicker text-navy/50 mb-2">Nově u nás</p>
      {data.newcomers.length === 0 && <p className="text-sm text-navy/55">Poslední půlrok nikdo.</p>}
      <ul className="space-y-2">
        {data.newcomers.map(n => { const p = person(n.id); return (
          <li key={n.id}>
            <Link href={`/team/${n.id}`} className="flex items-center gap-3 group">
              <Avatar p={p} size={32} fontSize={11} />
              <span className="flex-1 min-w-0">
                <span className="block text-sm font-semibold text-navy group-hover:text-violet truncate">{p.name}</span>
                <span className="block text-[11px] text-navy/55 truncate">{p.position} · {p.department}</span>
              </span>
              <span className="text-[10px] font-bold uppercase tracking-[0.06em] bg-mint text-navy px-1.5 py-0.5">od {n.since}</span>
            </Link>
          </li>
        ) })}
      </ul>
    </Card>
  )
}

/* ── Zkratky do pilířů ── */
export function Shortcuts({ data, vertical }: { data: DashData; vertical?: boolean }) {
  const s = data.shortcuts
  const tiles = [
    { href: '/profile?tab=vyplata', icon: IconBanknote, label: 'Moje odměna', value: s.lastPay ?? '—', hint: s.lastPayLabel ? `výplata ${s.lastPayLabel}` : 'zatím bez výplaty' },
    { href: '/profile?tab=majetek', icon: IconLaptop, label: 'Majetek', value: String(s.assets), hint: plural(s.assets, 'věc zapůjčená', 'věci zapůjčené', 'věcí zapůjčeno') },
    { href: '/smernice', icon: IconBook, label: 'Směrnice', value: `${s.dirAcked}/${s.dirTotal}`, hint: 'odsouhlaseno' },
    { href: '/feedback', icon: IconHeart, label: 'Schránka důvěry', value: 'Ozvi se', hint: 'anonymně i se jménem' },
  ]
  return (
    <div className={vertical ? 'space-y-3' : 'grid grid-cols-2 lg:grid-cols-4 gap-3'}>
      {tiles.map((t, i) => {
        const Icon = t.icon
        return (
          <Link
            key={t.href}
            href={t.href}
            className="group bg-white border border-[rgba(13,33,79,0.14)] p-5 flex items-start gap-3 hover:border-navy transition-colors"
            style={{ animation: `fb-rise .45s cubic-bezier(.16,1,.3,1) ${i * 60}ms backwards` }}
          >
            <span className="w-9 h-9 bg-alice flex items-center justify-center flex-shrink-0 text-navy"><Icon className="w-5 h-5" /></span>
            <span className="min-w-0">
              <span className="block text-[11px] font-bold uppercase tracking-[0.08em] text-navy/50">{t.label}</span>
              <span className="block font-headline text-navy text-[20px] leading-tight group-hover:text-violet transition-colors" style={{ fontWeight: 600 }}>{t.value}</span>
              <span className="block text-[11px] text-navy/55">{t.hint}</span>
            </span>
          </Link>
        )
      })}
    </div>
  )
}

/* ── HR k vyřízení (jen admin) ── */
export function HrQueue({ data }: { data: DashData }) {
  if (!data.hr) return null
  const items = [
    { href: '/admin/feedback', icon: IconHeart, n: data.hr.feedbackNew, label: plural(data.hr.feedbackNew, 'nová zpráva', 'nové zprávy', 'nových zpráv'), sub: 've schránce důvěry' },
    { href: '/admin/smlouvy', icon: IconContract, n: data.hr.contractsToSign, label: plural(data.hr.contractsToSign, 'smlouva', 'smlouvy', 'smluv'), sub: 'čeká na tvůj podpis' },
    { href: '/admin/odmeny?sub=doklady', icon: IconShield, n: data.hr.expensesPending, label: plural(data.hr.expensesPending, 'doklad', 'doklady', 'dokladů'), sub: 'ke schválení' },
    { href: '/admin/smlouvy', icon: IconUser, n: data.hr.expiring, label: plural(data.hr.expiring, 'smlouva končí', 'smlouvy končí', 'smluv končí'), sub: 'do 3 měsíců' },
  ]
  return (
    <section className="bg-white border border-[rgba(13,33,79,0.14)] border-l-4 border-l-violet px-6 py-4">
      <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
        <p className="kicker text-violet">K vyřízení · HR</p>
        {items.map(it => {
          const Icon = it.icon
          return (
            <Link key={it.sub} href={it.href} className={`group flex items-center gap-2.5 ${it.n === 0 ? 'opacity-45' : ''}`}>
              <Icon className="w-4 h-4 text-navy" />
              <span className="font-headline text-navy text-[20px] leading-none" style={{ fontWeight: 600 }}>{it.n}</span>
              <span className="text-[12px] leading-tight text-navy/70 group-hover:text-violet">{it.label}<br /><span className="text-navy/45">{it.sub}</span></span>
            </Link>
          )
        })}
      </div>
    </section>
  )
}

export { IconTeam }
