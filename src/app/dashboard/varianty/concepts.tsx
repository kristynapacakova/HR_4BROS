'use client'

import { useEffect, useMemo, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { Avatar, plural, useProfiles } from '@/app/team/teamPeople'
import { toVocativeCz } from '@/lib/cz-vocative'
import { IconBanknote, IconLaptop, IconBook, IconHeart, IconTeam } from '@/components/BrandIcons'
import { usePeople, OFF_LABEL, type DashData } from './blocks'
import { computePayNext, loadPaySchedule, PAY_SCHEDULE_CHANGED_EVENT } from '@/lib/pay-schedule'

export interface Me { firstName: string; initial: string; position?: string; department?: string; tenure: string }

const MONTHS_SHORT = ['led', 'úno', 'bře', 'dub', 'kvě', 'čvn', 'čvc', 'srp', 'zář', 'říj', 'lis', 'pro']

/* ── sdílené: úkoly (server + fotka/BOZP z prohlížeče), pozdrav ── */
function useTodos(data: DashData) {
  const profiles = useProfiles()
  const [extra, setExtra] = useState<DashData['todos']>([])
  useEffect(() => {
    const list: DashData['todos'] = []
    if (data.meId && !profiles[data.meId]?.photo) list.push({ id: 'photo', label: 'Nahraj svou fotku', hint: 'Ať tě kolegové poznají v Týmu', href: '/profile' })
    let bozp: string | null = null
    try { bozp = localStorage.getItem('fb-bozp-last-done') } catch { /* noop */ }
    if (!bozp || new Date(bozp).getTime() + 365 * 86400000 < Date.now()) list.push({ id: 'bozp', label: 'Projdi školení BOZP', hint: 'Jednou ročně, zabere pár minut', href: '/profile' })
    setExtra(list)
  }, [data.meId, profiles])
  return [...data.todos, ...extra]
}

function useGreeting() {
  const [g, setG] = useState('Ahoj')
  useEffect(() => {
    const h = new Date().getHours()
    setG(h < 10 ? 'Hezké ráno' : h < 13 ? 'Hezké dopoledne' : h < 18 ? 'Hezké odpoledne' : 'Hezký večer')
  }, [])
  return g
}

function useNick(firstName: string) {
  const [nick, setNick] = useState<string | null>(null)
  useEffect(() => { try { setNick(localStorage.getItem('fb-nickname')) } catch { /* noop */ } }, [])
  return nick?.trim() || toVocativeCz(firstName)
}

const rise = (i: number) => ({ animation: `fb-rise .5s cubic-bezier(.16,1,.3,1) ${i * 70}ms backwards` })

function Corner() {
  return (
    <div className="absolute right-0 bottom-0" style={{ width: 36, height: 36 }} aria-hidden="true">
      <div className="absolute top-0 right-0 bg-gold" style={{ width: 18, height: 18 }} />
      <div className="absolute bottom-0 left-0 bg-violet" style={{ width: 18, height: 18 }} />
    </div>
  )
}

function Check({ tone = 'light' }: { tone?: 'light' | 'dark' }) {
  return <span className={`w-5 h-5 border-2 flex-shrink-0 transition-colors ${tone === 'dark' ? 'border-white/40 group-hover:border-gold' : 'border-navy/30 group-hover:border-violet'}`} />
}

/* ════════════════════════════════════════════════════════════════════
   1 · BENTO — barevné dlaždice různé velikosti
   ════════════════════════════════════════════════════════════════════ */
export function ConceptBento({ data, me, events }: { data: DashData; me: Me; events: ReactNode }) {
  const todos = useTodos(data)
  const greeting = useGreeting()
  const name = useNick(me.firstName)
  const person = usePeople()
  const s = data.shortcuts
  const t = data.today
  const out = [...t.ho.map(id => ({ id, l: 'home office' })), ...t.off.map(o => ({ id: o.id, l: OFF_LABEL[o.type] ?? 'mimo' }))]

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
      {/* navy — pozdrav + úkoly */}
      <section className="relative bg-navy text-white p-7 md:col-span-2 lg:row-span-2 overflow-hidden flex flex-col" style={rise(0)}>
        <p className="kicker text-gold text-[11px]">{greeting}</p>
        <h1 className="font-headline text-[38px] leading-[1.05] mt-1" style={{ fontWeight: 600 }}>{name}</h1>
        <p className="text-white/60 text-sm mt-1">{me.position} · jsi s námi {me.tenure}</p>

        <div className="mt-auto pt-8">
          <p className="kicker text-white/55 mb-3">{todos.length ? `Čeká na tebe · ${todos.length}` : 'Čeká na tebe'}</p>
          {todos.length === 0 ? (
            <p className="flex items-center gap-3 font-semibold"><span className="w-7 h-7 bg-mint text-navy flex items-center justify-center">✓</span>Máš hotovo, díky!</p>
          ) : (
            <ul className="space-y-1">
              {todos.map(td => (
                <li key={td.id}>
                  <Link href={td.href} className="group flex items-center gap-3 py-2">
                    <Check tone="dark" />
                    <span className="flex-1 font-semibold text-[15px] group-hover:text-gold transition-colors">{td.label}</span>
                    <span className="text-white/30 group-hover:text-gold">→</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
        <Corner />
      </section>

      {/* gold — odměna */}
      <Link href="/payslips" className="group bg-gold text-navy p-7 md:col-span-2 flex flex-col justify-between min-h-[170px]" style={rise(1)}>
        <div className="flex items-center justify-between">
          <p className="kicker">{data.pay?.kind === 'ICO' ? 'Poslední faktura' : 'Poslední výplata'}</p>
          <IconBanknote className="w-6 h-6" />
        </div>
        <div>
          <p className="font-headline text-[44px] leading-none" style={{ fontWeight: 600 }}>{data.pay?.amount ?? '—'}</p>
          <p className="text-sm mt-2 flex items-center justify-between">{data.pay?.label}<span className="font-semibold group-hover:underline">Moje odměna →</span></p>
        </div>
      </Link>

      {/* mint — dnes ve firmě */}
      <section className="bg-mint text-navy p-6 flex flex-col" style={rise(2)}>
        <p className="kicker">Dnes ve firmě</p>
        <p className="font-headline text-[40px] leading-none mt-3" style={{ fontWeight: 600 }}>{t.inOffice}<span className="text-navy/45 text-[22px]">/{t.total}</span></p>
        <p className="text-xs mt-1">v kanceláři</p>
        <div className="mt-auto pt-4 flex -space-x-1.5">
          {out.slice(0, 6).map(o => { const p = person(o.id); return (
            <Link key={o.id} href={`/team/${o.id}`} title={`${p.name} — ${o.l}`} className="outline outline-2 outline-mint"><Avatar p={p} size={30} fontSize={10} /></Link>
          ) })}
        </div>
        {out.length > 0 && <p className="text-[11px] mt-1.5 text-navy/70">{out.length} {plural(out.length, 'člověk', 'lidi', 'lidí')} mimo kancl</p>}
      </section>

      {/* violet — narozeniny */}
      <section className="bg-violet text-white p-6 flex flex-col" style={rise(3)}>
        <p className="kicker text-white/70">Brzy slaví</p>
        {data.birthdays.length === 0 ? <p className="mt-3 text-sm text-white/80">Teď nikdo.</p> : (
          <ul className="mt-3 space-y-2.5">
            {data.birthdays.slice(0, 3).map(b => { const p = person(b.id); return (
              <li key={b.id}>
                <Link href={`/team/${b.id}`} className="flex items-center gap-2.5 group">
                  <Avatar p={p} size={30} fontSize={10} />
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold truncate group-hover:underline">{p.name.split(' ')[0]}</span>
                    <span className="block text-[11px] text-white/70">{b.inDays === 0 ? 'dnes!' : `${b.date} · za ${b.inDays} ${plural(b.inDays, 'den', 'dny', 'dní')}`}</span>
                  </span>
                </Link>
              </li>
            ) })}
          </ul>
        )}
      </section>

      {/* alice — nově u nás */}
      <section className="bg-alice text-navy p-6 md:col-span-2" style={rise(4)}>
        <div className="flex items-baseline justify-between">
          <p className="kicker text-navy/55">Nově u nás</p>
          <Link href="/team" className="text-sm font-semibold text-navy/60 hover:text-violet">Celý tým →</Link>
        </div>
        <ul className="mt-3 grid sm:grid-cols-2 gap-3">
          {data.newcomers.map(n => { const p = person(n.id); return (
            <li key={n.id}>
              <Link href={`/team/${n.id}`} className="flex items-center gap-3 group">
                <Avatar p={p} size={44} fontSize={14} />
                <span className="min-w-0">
                  <span className="block font-semibold group-hover:text-violet truncate">{p.name}</span>
                  <span className="block text-xs text-navy/55 truncate">{p.position} · od {n.since}</span>
                </span>
              </Link>
            </li>
          ) })}
        </ul>
      </section>

      {/* bílé — majetek, směrnice */}
      {[
        { href: '/profile?tab=majetek', icon: IconLaptop, k: 'Majetek', v: String(s.assets), h: plural(s.assets, 'věc u tebe', 'věci u tebe', 'věcí u tebe') },
        { href: '/smernice', icon: IconBook, k: 'Směrnice', v: `${s.dirAcked}/${s.dirTotal}`, h: 'odsouhlaseno' },
      ].map((x, i) => { const I = x.icon; return (
        <Link key={x.href} href={x.href} className="group bg-white border border-[rgba(13,33,79,0.14)] hover:border-navy p-6 flex flex-col justify-between" style={rise(5 + i)}>
          <div className="flex items-center justify-between"><p className="kicker text-navy/55">{x.k}</p><I className="w-5 h-5 text-navy" /></div>
          <div className="mt-4">
            <p className="font-headline text-navy text-[34px] leading-none group-hover:text-violet" style={{ fontWeight: 600 }}>{x.v}</p>
            <p className="text-xs text-navy/55 mt-1">{x.h}</p>
          </div>
        </Link>
      ) })}

      {/* kalendář */}
      <div className="md:col-span-2 lg:col-span-3" style={rise(7)}>{events}</div>

      {/* navy — schránka */}
      <Link href="/feedback" className="group relative bg-navy text-white p-6 flex flex-col justify-between overflow-hidden" style={rise(8)}>
        <IconHeart className="w-6 h-6 text-gold" />
        <div className="mt-6">
          <p className="font-headline text-[20px] leading-tight" style={{ fontWeight: 600 }}>Něco tě trápí?</p>
          <p className="text-sm text-white/60 mt-1 group-hover:text-gold">Schránka důvěry →</p>
        </div>
      </Link>
    </div>
  )
}

/* ════════════════════════════════════════════════════════════════════
   2 · HLAVIČKA S ÚKOLY — navy blok nese úkoly i „dnes ve firmě“
   ════════════════════════════════════════════════════════════════════ */
export type HeroStrip = 'tym' | 'mesic' | 'penize' | 'akce'

/* Nejbližší akce — stejné zdroje jako Kalendář akcí (ruční akce + Google iCal). Bez nich ukázková data. */
type UpEvent = { id: string; title: string; date: string; demo?: boolean }
const DEMO_EVENTS = (): UpEvent[] => {
  const y = new Date().getFullYear()
  return [
    { id: 'd1', title: 'Snídaně s celou firmou', date: `${y}-12-03`, demo: true },
    { id: 'd2', title: 'Vánoční večírek 4Bros', date: `${y}-12-18`, demo: true },
    { id: 'd3', title: 'Kancelář zavřená — svátky', date: `${y}-12-23`, demo: true },
  ]
}
function useUpcomingEvents(): UpEvent[] {
  const [list, setList] = useState<UpEvent[]>([])
  useEffect(() => {
    const today = new Date(); today.setHours(0, 0, 0, 0)
    const keep = (e: UpEvent) => new Date(e.date).getTime() >= today.getTime()
    let local: UpEvent[] = []
    try { local = JSON.parse(localStorage.getItem('fb-company-events') ?? '[]') } catch { /* noop */ }
    let ics = ''
    try { ics = localStorage.getItem('fb-events-ics') ?? '' } catch { /* noop */ }
    const finish = (g: UpEvent[]) => {
      const all = [...g, ...local].filter(keep).sort((a, b) => a.date.localeCompare(b.date))
      setList(all.length ? all : DEMO_EVENTS().filter(keep))
    }
    if (!ics) { finish([]); return }
    fetch(`/api/events?url=${encodeURIComponent(ics)}`).then(r => r.json())
      .then(d => finish(((d.events ?? []) as { title: string; date: string }[]).map((e, i) => ({ id: `g${i}`, title: e.title, date: e.date }))))
      .catch(() => finish([]))
  }, [])
  return list
}

export function ConceptHero({ data, me, events, strip = 'tym' }: { data: DashData; me: Me; events: ReactNode; strip?: HeroStrip }) {
  const todos = useTodos(data)
  const greeting = useGreeting()
  const name = useNick(me.firstName)
  const person = usePeople()
  const upcoming = useUpcomingEvents()
  // termíny podle nastavení HR (Přehled odměn) — server posílá výchozí
  const [payNext, setPayNext] = useState(data.payNext)
  useEffect(() => {
    const refresh = () => setPayNext(computePayNext(!!data.isIco, loadPaySchedule()))
    refresh()
    window.addEventListener(PAY_SCHEDULE_CHANGED_EVENT, refresh)
    return () => window.removeEventListener(PAY_SCHEDULE_CHANGED_EVENT, refresh)
  }, [data.isIco])
  const s = data.shortcuts
  const t = data.today
  const meP = data.meId ? person(data.meId) : null
  const subtitle = [me.position, me.department].filter((x, i, a) => x && a.findIndex(y => y?.toLowerCase() === x.toLowerCase()) === i).join(' · ')
  const team = data.myTeam

  /* ── karty pod hlavičkou ── */
  const payCard = (
    <Link key="pay" href="/payslips" className="group relative bg-gold text-navy p-6 flex flex-col overflow-hidden" style={rise(0)}>
      <div className="flex items-center justify-between">
        <p className="kicker">{data.pay?.kind === 'ICO' ? 'Poslední faktura' : 'Poslední výplata'}</p>
        <IconBanknote className="w-6 h-6" />
      </div>
      <p className="font-headline text-[38px] leading-none mt-5" style={{ fontWeight: 600 }}>{data.pay?.amount ?? '—'}</p>
      <p className="text-sm mt-2">{data.pay?.label}</p>
      <div className="mt-auto pt-6 flex justify-between items-end text-sm">
        <span>Benefit · <b>{data.benefit ?? '—'}</b></span>
        <span className="font-semibold group-hover:underline">Moje odměna →</span>
      </div>
    </Link>
  )
  const peopleCard = (
    <section key="people" className="bg-white border border-[rgba(13,33,79,0.14)] p-6" style={rise(1)}>
      <div className="flex items-baseline justify-between mb-4">
        <p className="kicker text-navy/55">Lidé</p>
        <Link href="/team" className="text-sm font-semibold text-navy/60 hover:text-violet">Tým →</Link>
      </div>
      <ul className="space-y-3">
        {data.birthdays.slice(0, 2).map(b => { const p = person(b.id); return (
          <li key={b.id}><Link href={`/team/${b.id}`} className="flex items-center gap-3 group">
            <Avatar p={p} size={40} fontSize={13} />
            <span className="flex-1 min-w-0"><span className="block text-sm font-semibold text-navy group-hover:text-violet truncate">{p.name}</span><span className="block text-[11px] text-navy/55">narozeniny {b.date}</span></span>
            <span className="text-[10px] font-bold uppercase tracking-[0.06em] bg-violet text-white px-1.5 py-0.5">za {b.inDays} d</span>
          </Link></li>
        ) })}
        {(strip === 'penize' || strip === 'akce') && (data.anniversaries ?? []).slice(0, 2).map(a => { const p = person(a.id); return (
          <li key={'a' + a.id}><Link href={`/team/${a.id}`} className="flex items-center gap-3 group">
            <Avatar p={p} size={40} fontSize={13} />
            <span className="flex-1 min-w-0"><span className="block text-sm font-semibold text-navy group-hover:text-violet truncate">{p.name}</span><span className="block text-[11px] text-navy/55">pracovní výročí {a.date}</span></span>
            <span className="text-[10px] font-bold uppercase tracking-[0.06em] bg-gold text-navy px-1.5 py-0.5">{a.years} {plural(a.years, 'rok', 'roky', 'let')} u nás</span>
          </Link></li>
        ) })}
        {data.newcomers.slice(0, 2).map(n => { const p = person(n.id); return (
          <li key={n.id}><Link href={`/team/${n.id}`} className="flex items-center gap-3 group">
            <Avatar p={p} size={40} fontSize={13} />
            <span className="flex-1 min-w-0"><span className="block text-sm font-semibold text-navy group-hover:text-violet truncate">{p.name}</span><span className="block text-[11px] text-navy/55 truncate">{p.position}</span></span>
            <span className="text-[10px] font-bold uppercase tracking-[0.06em] bg-mint text-navy px-1.5 py-0.5">nově</span>
          </Link></li>
        ) })}
      </ul>
    </section>
  )
  const teamCard = team && (
    <section key="team" className="bg-alice p-6" style={rise(1)}>
      <div className="flex items-baseline justify-between mb-4">
        <p className="kicker text-navy/55">Tvůj tým · {team.name}</p>
        <Link href="/team" className="text-sm font-semibold text-navy/60 hover:text-violet">Tým →</Link>
      </div>
      <div className="grid grid-cols-3 gap-3">
        {team.ids.slice(0, 6).map(id => { const p = person(id); return (
          <Link key={id} href={`/team/${id}`} className="group text-center">
            <span className="block mx-auto w-fit"><Avatar p={p} size={56} fontSize={16} /></span>
            <span className="block text-[12px] font-semibold text-navy mt-1.5 truncate group-hover:text-violet">{p.name.split(' ')[0]}</span>
          </Link>
        ) })}
      </div>
    </section>
  )
  const thingsCard = (
    <section key="things" className="bg-white border border-[rgba(13,33,79,0.14)] p-6" style={rise(2)}>
      <p className="kicker text-navy/55 mb-2">Moje věci</p>
      {[
        { href: '/profile?tab=majetek', icon: IconLaptop, l: 'Majetek', v: `${s.assets} ${plural(s.assets, 'věc', 'věci', 'věcí')}` },
        { href: '/smernice', icon: IconBook, l: 'Směrnice', v: `${s.dirAcked}/${s.dirTotal}` },
        ...(strip === 'penize' || strip === 'akce' ? [{ href: '/payslips', icon: IconBanknote, l: 'Benefit', v: data.benefit ?? '—' }] : []),
        { href: '/feedback', icon: IconHeart, l: 'Schránka důvěry', v: 'napsat' },
        { href: '/team', icon: IconTeam, l: 'Tým Four Bros', v: `${t.total} lidí` },
      ].map(x => { const I = x.icon; return (
        <Link key={x.href} href={x.href} className="group flex items-center gap-3 py-2.5 border-b last:border-0 border-[rgba(13,33,79,0.08)]">
          <span className="w-8 h-8 bg-alice flex items-center justify-center"><I className="w-4 h-4 text-navy" /></span>
          <span className="flex-1 text-sm font-semibold text-navy group-hover:text-violet">{x.l}</span>
          <span className="text-sm text-navy/55">{x.v}</span>
        </Link>
      ) })}
    </section>
  )
  const hr = data.hrContact ? person(data.hrContact.id) : null
  const newsCard = (
    <section key="news" className="bg-white border border-[rgba(13,33,79,0.14)] flex flex-col" style={rise(2)}>
      <div className="p-6 pb-2">
        <p className="kicker text-navy/55 mb-3">Novinky od HR</p>
        <ul className="space-y-3">
          {(data.news ?? []).map(n => (
            <li key={n.id}>
              <Link href="/smernice" className="group flex items-start gap-3">
                <span className="w-1 self-stretch bg-violet flex-shrink-0" />
                <span className="flex-1 min-w-0">
                  <span className="block text-[11px] text-navy/50">{n.category} · {n.date}</span>
                  <span className="block text-sm font-semibold text-navy group-hover:text-violet">{n.title}</span>
                </span>
                {n.mine && <span className="text-[10px] font-bold uppercase tracking-[0.06em] bg-gold text-navy px-1.5 py-0.5 flex-shrink-0">potvrdit</span>}
              </Link>
            </li>
          ))}
        </ul>
      </div>
      {hr && data.hrContact && (
        <div className="mt-auto m-4 mt-4 bg-alice p-4 flex items-center gap-3">
          <Avatar p={hr} size={44} fontSize={14} />
          <span className="flex-1 min-w-0">
            <span className="block text-[11px] text-navy/55">Potřebuješ něco? Obrať se na</span>
            <span className="block text-sm font-semibold text-navy truncate">{hr.name}</span>
            <span className="block text-[11px] text-navy/55 truncate">{hr.position}</span>
          </span>
          <a href={`mailto:${data.hrContact.email}`} className="text-sm font-semibold text-violet hover:underline flex-shrink-0">Napsat →</a>
        </div>
      )}
    </section>
  )
  const eventsCard = (
    <section key="events" className="bg-white border border-[rgba(13,33,79,0.14)] p-6" style={rise(1)}>
      <div className="flex items-baseline justify-between mb-4">
        <p className="kicker text-navy/55">Kalendář akcí</p>
        {upcoming[0]?.demo && <span className="text-[10px] text-navy/35">ukázka</span>}
      </div>
      {upcoming.length === 0 ? <p className="text-sm text-navy/55">Zatím nic v kalendáři.</p> : (
        <ul className="space-y-3">
          {upcoming.slice(0, 4).map((e, i) => {
            const d = new Date(e.date)
            const days = Math.round((d.setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 86400000)
            const dd = new Date(e.date)
            return (
              <li key={e.id} className="flex items-center gap-3">
                <span className={`${i === 0 ? 'bg-gold' : 'bg-alice'} text-navy w-12 py-1.5 text-center leading-none flex-shrink-0`}>
                  <span className="block font-headline text-[20px]" style={{ fontWeight: 600 }}>{dd.getDate()}</span>
                  <span className="block text-[10px] font-bold uppercase tracking-[0.08em] mt-0.5">{MONTHS_SHORT[dd.getMonth()]}</span>
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-semibold text-navy">{e.title}</span>
                  <span className="block text-[11px] text-navy/50">{days === 0 ? 'dnes' : days === 1 ? 'zítra' : `za ${days} ${plural(days, 'den', 'dny', 'dní')}`}</span>
                </span>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
  const cards = strip === 'tym' ? [payCard, peopleCard, thingsCard]
    : strip === 'mesic' ? [payCard, teamCard, thingsCard]
    : strip === 'penize' ? [peopleCard, eventsCard, newsCard]
    : [peopleCard, newsCard] // akce

  /* ── spodní pruh hlavičky ── */
  const chip = (id: string, label: string, tag: string, tagCls: string) => { const p = person(id); return (
    <Link key={id + tag} href={`/team/${id}`} className="flex items-center gap-2 bg-white/10 hover:bg-white/20 pr-2.5">
      <Avatar p={p} size={30} fontSize={11} />
      <span className="text-[12px] font-semibold">{label}</span>
      <span className={`text-[10px] font-bold uppercase tracking-[0.06em] px-1.5 py-0.5 ${tagCls}`}>{tag}</span>
    </Link>
  ) }

  let stripEl: ReactNode = null
  if (strip === 'tym' && team) {
    stripEl = (
      <>
        <p className="kicker text-white/55">Tvůj tým · {team.name}</p>
        <div className="flex flex-wrap gap-3">
          {team.ids.map((id, i) => { const p = person(id); return (
            <Link key={id} href={`/team/${id}`} className="group flex items-center gap-2" style={rise(i)}>
              <span className="outline outline-2 outline-transparent group-hover:outline-gold"><Avatar p={p} size={34} fontSize={12} /></span>
              <span className="text-[13px] font-semibold group-hover:text-gold">{p.name.split(' ')[0]}</span>
            </Link>
          ) })}
        </div>
      </>
    )
  } else if (strip === 'mesic') {
    const items = [
      ...data.birthdays.map(b => ({ k: b.inDays, el: chip(b.id, `${person(b.id).name.split(' ')[0]} · ${b.date}`, 'narozeniny', 'bg-violet text-white') })),
      ...(data.anniversaries ?? []).map(a => ({ k: a.inDays, el: chip(a.id, `${person(a.id).name.split(' ')[0]} · ${a.date}`, `${a.years} ${plural(a.years, 'rok', 'roky', 'let')} u nás`, 'bg-gold text-navy') })),
      ...data.newcomers.map(n => ({ k: 99, el: chip(n.id, person(n.id).name.split(' ')[0], 'nově u nás', 'bg-mint text-navy') })),
    ].sort((a, b) => a.k - b.k)
    stripEl = (
      <>
        <p className="kicker text-white/55">Tento měsíc ve 4Bros</p>
        <div className="flex flex-wrap gap-2">{items.length ? items.map(x => x.el) : <span className="text-sm text-white/60">Klidný měsíc — žádné narozeniny ani výročí.</span>}</div>
      </>
    )
  } else if (strip === 'penize' && payNext) {
    const pn = payNext
    stripEl = (
      <Link href="/payslips" className="group flex flex-wrap items-center gap-x-6 gap-y-2 w-full">
        <span className="bg-gold text-navy px-3 py-2 text-center leading-none">
          <span className="block font-headline text-[26px]" style={{ fontWeight: 600 }}>{pn.inDays}</span>
          <span className="block text-[10px] font-bold uppercase tracking-[0.08em] mt-0.5">{plural(pn.inDays, 'den', 'dny', 'dní')}</span>
        </span>
        <span className="flex-1 min-w-0">
          <span className="block font-semibold text-[15px] group-hover:text-gold">{pn.title}</span>
          <span className="block text-[12px] text-white/55">{pn.sub}</span>
        </span>
        <span className="text-white/40 group-hover:text-gold">→</span>
      </Link>
    )
  }

  if (strip === 'akce') {
    stripEl = (
      <>
        <p className="kicker text-white/55">Nejbližší akce</p>
        <div className="flex flex-wrap gap-3 flex-1">
          {upcoming.length === 0 && <span className="text-sm text-white/60">Zatím nic v kalendáři.</span>}
          {upcoming.slice(0, 3).map((e, i) => {
            const d = new Date(e.date)
            return (
              <div key={e.id} className="flex items-center gap-3 bg-white/10 pr-4" style={rise(i)}>
                <span className={`${i === 0 ? 'bg-gold text-navy' : 'bg-white/15 text-white'} w-12 py-1.5 text-center leading-none`}>
                  <span className="block font-headline text-[20px]" style={{ fontWeight: 600 }}>{d.getDate()}</span>
                  <span className="block text-[10px] font-bold uppercase tracking-[0.08em] mt-0.5">{MONTHS_SHORT[d.getMonth()]}</span>
                </span>
                <span className="text-[13px] font-semibold">{e.title}</span>
              </div>
            )
          })}
        </div>
        {upcoming[0]?.demo && <span className="text-[10px] text-white/35">ukázka — napojí se z Kalendáře akcí</span>}
      </>
    )
  }

  return (
    <div className="space-y-5">
      <section className="relative bg-navy text-white overflow-hidden">
        <div className="grid lg:grid-cols-[1fr_420px] gap-8 px-7 sm:px-9 pt-8 pb-7">
          <div className="flex flex-col">
            <div className="flex items-end gap-5">
              {meP ? <Avatar p={meP} size={88} fontSize={30} /> : <span className="w-[88px] h-[88px] bg-white/10 flex items-center justify-center font-headline text-3xl">{me.initial}</span>}
              <div>
                <p className="kicker text-gold text-[11px] mb-2">{greeting}</p>
                <h1 className="font-headline text-[38px] leading-[1.05]" style={{ fontWeight: 600 }}>{name}</h1>
                <p className="text-white/65 text-[15px] mt-1">{subtitle}</p>
              </div>
            </div>
            <div className="mt-6 flex flex-wrap gap-2">
              <span className="bg-gold text-navy px-3 py-1.5 text-sm font-semibold">Jsi s námi {me.tenure}</span>
              {todos.length === 0 && <span className="bg-mint text-navy px-3 py-1.5 text-sm font-semibold">Všechno vyřízeno ✓</span>}
            </div>
            {/* schody 4B — dekorace */}
            <div className="hidden lg:flex items-end gap-1 mt-auto pt-8" aria-hidden="true">
              {[10, 18, 26, 34].map((h, i) => <span key={h} className={i === 3 ? 'bg-gold' : 'bg-white/15'} style={{ width: 14, height: h }} />)}
            </div>
          </div>
          {/* úkoly — bílý papír na navy */}
          <div className="bg-white text-navy p-5 self-start">
            <div className="flex items-baseline justify-between mb-2">
              <p className="font-headline text-[17px]" style={{ fontWeight: 600 }}>Čeká na tebe</p>
              <span className="text-xs text-navy/50">{todos.length ? `${todos.length} ${plural(todos.length, 'úkol', 'úkoly', 'úkolů')}` : ''}</span>
            </div>
            {todos.length === 0 ? (
              <p className="flex items-center gap-3 py-2 font-semibold"><span className="w-7 h-7 bg-mint flex items-center justify-center">✓</span>Máš hotovo, díky!</p>
            ) : (
              <ul className="divide-y divide-[rgba(13,33,79,0.08)]">
                {todos.map((td, i) => (
                  <li key={td.id}>
                    <Link href={td.href} className="group flex items-center gap-3 py-2.5" style={rise(i)}>
                      <Check />
                      <span className="flex-1 min-w-0">
                        <span className="block text-sm font-semibold group-hover:text-violet">{td.label}</span>
                        <span className="block text-[11px] text-navy/50">{td.hint}</span>
                      </span>
                      <span className="text-navy/30 group-hover:text-violet">→</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
        {stripEl && (
          <div className="border-t border-white/15 px-7 sm:px-9 py-4 pr-16 flex flex-wrap items-center gap-x-6 gap-y-3">{stripEl}</div>
        )}
        <Corner />
      </section>

      <div className={`grid gap-5 ${cards.length === 2 ? 'lg:grid-cols-2' : 'lg:grid-cols-3'}`}>{cards}</div>

      {((strip !== 'akce' && strip !== 'penize') || data.isAdmin) && events}
    </div>
  )
}

/* ════════════════════════════════════════════════════════════════════
   3 · NÁSTĚNKA — co se děje tento týden, v čase; vpravo „moje“
   ════════════════════════════════════════════════════════════════════ */
type FeedItem = { key: string; day: Date; tag: string; tagCls: string; title: string; sub?: string; href: string; people?: string[] }

export function ConceptBoard({ data, me, events }: { data: DashData; me: Me; events: ReactNode }) {
  const todos = useTodos(data)
  const greeting = useGreeting()
  const name = useNick(me.firstName)
  const person = usePeople()
  const s = data.shortcuts
  const t = data.today
  const [now, setNow] = useState<Date | null>(null)
  useEffect(() => { const d = new Date(); d.setHours(0, 0, 0, 0); setNow(d) }, [])

  const feed = useMemo<FeedItem[]>(() => {
    if (!now) return []
    const items: FeedItem[] = []
    if (t.ho.length) items.push({ key: 'ho', day: now, tag: 'Home office', tagCls: 'bg-violet text-white', title: t.ho.map(id => person(id).name.split(' ')[0]).join(', '), sub: 'pracují dnes z domu', href: '/team', people: t.ho })
    if (t.off.length) items.push({ key: 'off', day: now, tag: 'Mimo', tagCls: 'bg-gold text-navy', title: t.off.map(o => `${person(o.id).name.split(' ')[0]} (${OFF_LABEL[o.type] ?? 'mimo'})`).join(', '), sub: 'dnes nejsou k zastižení', href: '/team', people: t.off.map(o => o.id) })
    data.birthdays.forEach(b => items.push({ key: `b${b.id}`, day: new Date(now.getTime() + b.inDays * 86400000), tag: 'Narozeniny', tagCls: 'bg-alice text-violet', title: `${person(b.id).name} slaví`, sub: b.inDays === 0 ? 'dnes — popřej!' : `za ${b.inDays} ${plural(b.inDays, 'den', 'dny', 'dní')}`, href: `/team/${b.id}`, people: [b.id] }))
    return items.sort((a, b) => a.day.getTime() - b.day.getTime())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now, data, t])

  const dateLabel = now?.toLocaleDateString('cs-CZ', { weekday: 'long', day: 'numeric', month: 'long' }) ?? ''

  return (
    <div className="space-y-5">
      <section className="relative bg-navy text-white overflow-hidden px-7 sm:px-9 py-7">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="kicker text-gold text-[11px] mb-2">{dateLabel ? dateLabel[0].toUpperCase() + dateLabel.slice(1) : greeting}</p>
            <h1 className="font-headline text-[34px] leading-[1.1]" style={{ fontWeight: 600 }}>{greeting}, {name}.</h1>
            <p className="text-white/65 text-[15px] mt-1.5">
              {todos.length ? <>Máš <span className="text-gold font-semibold">{todos.length} {plural(todos.length, 'věc', 'věci', 'věcí')}</span> k vyřízení. </> : 'Všechno máš vyřízené. '}
              V kanceláři je dnes {t.inOffice} z {t.total} lidí.
            </p>
          </div>
          <div className="bg-gold text-navy px-5 py-3 mr-6">
            <p className="kicker mb-0.5 opacity-70">Jsi s námi už</p>
            <p className="font-headline text-lg leading-tight font-bold">{me.tenure}</p>
          </div>
        </div>
        <Corner />
      </section>

      <div className="grid lg:grid-cols-[1fr_320px] gap-5 items-start">
        {/* nástěnka */}
        <section className="bg-white border border-[rgba(13,33,79,0.14)]">
          <h3 className="font-headline text-navy text-[18px] px-6 pt-5 pb-3" style={{ fontWeight: 600 }}>Na nástěnce</h3>
          <ul>
            {todos.map((td, i) => (
              <li key={td.id} className="border-t border-[rgba(13,33,79,0.08)]">
                <Link href={td.href} className="group flex items-center gap-4 px-6 py-3.5 hover:bg-alice/50" style={rise(i)}>
                  <span className="w-12 text-center"><span className="inline-block w-5 h-5 border-2 border-navy/30 group-hover:border-violet" /></span>
                  <span className="flex-1 min-w-0">
                    <span className="text-[10px] font-bold uppercase tracking-[0.08em] bg-navy text-gold px-1.5 py-0.5">Úkol</span>
                    <span className="block text-sm font-semibold text-navy mt-1 group-hover:text-violet">{td.label}</span>
                    <span className="block text-xs text-navy/50">{td.hint}</span>
                  </span>
                  <span className="text-navy/30 group-hover:text-violet">→</span>
                </Link>
              </li>
            ))}
            {feed.map((f, i) => (
              <li key={f.key} className="border-t border-[rgba(13,33,79,0.08)]">
                <Link href={f.href} className="group flex items-center gap-4 px-6 py-3.5 hover:bg-alice/50" style={rise(todos.length + i)}>
                  <span className="w-12 text-center leading-none">
                    <span className="block font-headline text-navy text-[24px]" style={{ fontWeight: 600 }}>{f.day.getDate()}</span>
                    <span className="block text-[10px] uppercase tracking-[0.08em] text-navy/50 mt-0.5">{now && f.day.getTime() === now.getTime() ? 'dnes' : MONTHS_SHORT[f.day.getMonth()]}</span>
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className={`text-[10px] font-bold uppercase tracking-[0.08em] px-1.5 py-0.5 ${f.tagCls}`}>{f.tag}</span>
                    <span className="block text-sm font-semibold text-navy mt-1 group-hover:text-violet truncate">{f.title}</span>
                    {f.sub && <span className="block text-xs text-navy/50">{f.sub}</span>}
                  </span>
                  <span className="hidden sm:flex -space-x-1.5">
                    {f.people?.slice(0, 4).map(id => <span key={id} className="outline outline-2 outline-white"><Avatar p={person(id)} size={28} fontSize={10} /></span>)}
                  </span>
                </Link>
              </li>
            ))}
            {data.newcomers.map((n, i) => { const p = person(n.id); return (
              <li key={n.id} className="border-t border-[rgba(13,33,79,0.08)]">
                <Link href={`/team/${n.id}`} className="group flex items-center gap-4 px-6 py-3.5 hover:bg-alice/50" style={rise(todos.length + feed.length + i)}>
                  <span className="w-12 flex justify-center"><Avatar p={p} size={36} fontSize={12} /></span>
                  <span className="flex-1 min-w-0">
                    <span className="text-[10px] font-bold uppercase tracking-[0.08em] bg-mint text-navy px-1.5 py-0.5">Nová posila</span>
                    <span className="block text-sm font-semibold text-navy mt-1 group-hover:text-violet">{p.name}</span>
                    <span className="block text-xs text-navy/50">{p.position} · {p.department} · od {n.since}</span>
                  </span>
                  <span className="text-navy/30 group-hover:text-violet">→</span>
                </Link>
              </li>
            ) })}
          </ul>
        </section>

        {/* moje */}
        <aside className="space-y-5">
          <Link href="/payslips" className="group block bg-gold text-navy p-6">
            <p className="kicker">{data.pay?.kind === 'ICO' ? 'Poslední faktura' : 'Poslední výplata'}</p>
            <p className="font-headline text-[32px] leading-none mt-3" style={{ fontWeight: 600 }}>{data.pay?.amount ?? '—'}</p>
            <p className="text-sm mt-1.5">{data.pay?.label}</p>
            <p className="text-sm font-semibold mt-4 group-hover:underline">Moje odměna →</p>
          </Link>
          <section className="bg-white border border-[rgba(13,33,79,0.14)] p-5">
            <p className="kicker text-navy/55 mb-1">Moje</p>
            {[
              { href: '/profile?tab=majetek', l: 'Majetek', v: `${s.assets}` },
              { href: '/smernice', l: 'Směrnice', v: `${s.dirAcked}/${s.dirTotal}` },
              { href: '/payslips', l: 'Benefit', v: data.benefit ?? '—' },
              { href: '/feedback', l: 'Schránka důvěry', v: '→' },
            ].map(x => (
              <Link key={x.l} href={x.href} className="group flex items-center justify-between py-2.5 border-b last:border-0 border-[rgba(13,33,79,0.08)]">
                <span className="text-sm font-semibold text-navy group-hover:text-violet">{x.l}</span>
                <span className="text-sm text-navy/60">{x.v}</span>
              </Link>
            ))}
          </section>
        </aside>
      </div>

      {events}
    </div>
  )
}
