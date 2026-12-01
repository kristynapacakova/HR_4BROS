'use client'

import { useState } from 'react'
import { Check, X, Gift } from 'lucide-react'
import { useIsActive } from '@/lib/user-status-client'
import { useTeamBudgets, proposeBonus, decideBonus, withdrawBonus, setBudgetPerPerson, DEFAULT_BUDGET_PER_PERSON } from '@/lib/team-budget-client'
import { Avatar, personView, useProfiles } from '@/app/team/teamPeople'
import { DEMO_TEAM } from '@/lib/mock-data'

const MONTHS = ['leden', 'únor', 'březen', 'duben', 'květen', 'červen', 'červenec', 'srpen', 'září', 'říjen', 'listopad', 'prosinec']
const kc = (n: number) => new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: 0 }).format(n) + ' Kč'
const TYPE: Record<string, string> = { HPP: 'HPP', DPP: 'DPP', DPC: 'DPČ', ICO: 'OSVČ' }
const STATUS = { PENDING: 'Čeká na HR', APPROVED: 'Schváleno', REJECTED: 'Zamítnuto' } as const

function StatusTag({ s }: { s: keyof typeof STATUS }) {
  if (s === 'APPROVED') return <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-navy/55"><Check className="w-3 h-3" />{STATUS[s]}</span>
  return <span className={`text-[10px] font-bold uppercase tracking-[0.06em] px-1.5 py-0.5 ${s === 'PENDING' ? 'bg-gold text-navy' : 'bg-navy text-white'}`}>{STATUS[s]}</span>
}

function Strip({ items }: { items: [string, string, string?][] }) {
  return (
    <div className="bg-navy text-white grid grid-cols-2 lg:grid-cols-4">
      {items.map(([l, v, sub], i) => (
        <div key={l} className={`px-6 py-4 ${i ? 'lg:border-l border-white/10' : ''}`}>
          <p className="kicker text-gold">{l}</p>
          <p className="font-headline text-[22px] leading-tight mt-1 whitespace-nowrap" style={{ fontWeight: 600 }}>{v}</p>
          {sub && <p className="text-xs text-white/55 mt-0.5">{sub}</p>}
        </div>
      ))}
    </div>
  )
}

/** Pro team leadera: roční budget týmu a přidělování bonusů členům (schvaluje HR). */
export function TeamBudgetPanel({ teamLeadId, teamLeadName, teamLeadEmail }: { teamLeadId: string; teamLeadName: string; teamLeadEmail: string }) {
  const isActive = useIsActive()
  const profiles = useProfiles()
  const tb = useTeamBudgets(isActive)
  const now = new Date()
  const [year, setYear] = useState(now.getFullYear())
  const [form, setForm] = useState<{ id: string; amount: string; title: string; month: number } | null>(null)
  const s = tb.summary(teamLeadId, year)
  const amt = Number(form?.amount) || 0
  const valid = form && amt > 0 && amt <= s.left && form.title.trim()
  const submit = () => {
    if (!form || !valid) return
    const m = DEMO_TEAM.find(x => x.id === form.id)!
    proposeBonus({ teamLeadId, teamLeadName, teamLeadEmail, employeeId: m.id, employeeName: m.name, amount: amt, title: form.title.trim(), month: form.month, year, budgetYear: year })
    setForm(null)
  }
  const inp = 'h-9 text-sm border border-[rgba(13,33,79,0.2)] bg-white px-3 text-navy focus:outline-none focus:border-violet'

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="font-headline text-navy text-lg flex-1" style={{ fontWeight: 600 }}>Budget týmu na bonusy</h2>
        <div className="flex border border-[rgba(13,33,79,0.14)] bg-white">
          {[now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1].map(y => (
            <button key={y} type="button" onClick={() => { setYear(y); setForm(null) }} className={`px-3 py-1.5 text-sm font-semibold ${y === year ? 'bg-navy text-white' : 'text-navy/60 hover:text-navy'}`}>{y}</button>
          ))}
        </div>
      </div>
      <Strip items={[
        ['Budget ' + year, kc(s.total), `${kc(tb.perPerson(year))} × ${s.team.length} ${s.team.length === 1 ? 'člověk' : s.team.length < 5 ? 'lidé' : 'lidí'}`],
        ['Schváleno', kc(s.approved)],
        ['Čeká na HR', kc(s.pending)],
        ['Zbývá', kc(s.left)],
      ]} />
      <div className="bg-white border border-[rgba(13,33,79,0.14)]">
        {s.team.length === 0 && <p className="px-6 py-8 text-center text-sm text-navy/50">Zatím ti HR nepřiřadilo nikoho do týmu.</p>}
        <ul className="divide-y divide-[rgba(13,33,79,0.06)]">
          {s.team.map(m => {
            const mine = s.bonuses.filter(b => b.employeeId === m.id)
            const sum = mine.reduce((t, b) => t + b.amount, 0)
            const open = form?.id === m.id
            return (
              <li key={m.id} className="px-5 py-3">
                <div className="flex items-center gap-3">
                  <Avatar p={personView(m, profiles[m.id])} size={32} fontSize={11} />
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm font-semibold text-navy truncate">{m.name}</span>
                    <span className="block text-[11px] text-navy/50">{TYPE[m.employmentType] ?? m.employmentType} · {m.position}</span>
                  </span>
                  <span className="text-sm text-navy/70 tabular-nums">{sum > 0 ? `+${kc(sum)}` : '—'}</span>
                  {!open && (
                    <button type="button" disabled={s.left <= 0} onClick={() => setForm({ id: m.id, amount: '', title: '', month: year === now.getFullYear() ? now.getMonth() + 1 : 12 })}
                      className="inline-flex items-center gap-1.5 bg-gold text-navy px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.06em] hover:bg-navy hover:text-white disabled:opacity-40 transition-colors">
                      <Gift className="w-3.5 h-3.5" />Přidělit bonus
                    </button>
                  )}
                </div>
                {mine.length > 0 && (
                  <ul className="ml-11 mt-1.5 space-y-1">
                    {mine.map(b => (
                      <li key={b.id} className="flex items-center gap-3 text-[12px] text-navy/70">
                        <span className="flex-1 min-w-0 truncate">{b.title} · výplata za {MONTHS[b.month - 1]}</span>
                        <span className="font-semibold text-navy tabular-nums">+{kc(b.amount)}</span>
                        <StatusTag s={b.status} />
                        {b.status === 'PENDING' && <button type="button" title="Stáhnout návrh" onClick={() => withdrawBonus(b.id)} className="text-navy/40 hover:text-navy"><X className="w-3.5 h-3.5" /></button>}
                      </li>
                    ))}
                  </ul>
                )}
                {open && form && (
                  <div className="ml-11 mt-2 bg-alice/70 border border-[rgba(13,33,79,0.08)] p-3 flex flex-wrap items-end gap-3">
                    <label className="block">
                      <span className="block text-[10px] font-bold uppercase tracking-[0.06em] text-navy/55 mb-1">Částka (max {kc(s.left)})</span>
                      <input type="number" min={1} max={s.left} className={`${inp} w-32`} value={form.amount} onChange={e => setForm({ ...form, amount: e.target.value })} autoFocus />
                    </label>
                    <label className="block flex-1 min-w-[200px]">
                      <span className="block text-[10px] font-bold uppercase tracking-[0.06em] text-navy/55 mb-1">Za co</span>
                      <input className={`${inp} w-full`} value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} placeholder="např. skvělá kampaň pro klienta" />
                    </label>
                    <label className="block">
                      <span className="block text-[10px] font-bold uppercase tracking-[0.06em] text-navy/55 mb-1">S výplatou za</span>
                      <select className={inp} value={form.month} onChange={e => setForm({ ...form, month: Number(e.target.value) })}>
                        {MONTHS.map((n, i) => <option key={n} value={i + 1}>{n} {year}</option>)}
                      </select>
                    </label>
                    <button type="button" onClick={() => setForm(null)} className="h-9 px-3 text-sm text-navy/60 hover:text-navy">Zrušit</button>
                    <button type="button" onClick={submit} disabled={!valid} className="h-9 bg-navy text-white px-4 text-sm font-semibold hover:bg-violet disabled:opacity-40">Poslat HR ke schválení</button>
                    {amt > s.left && <p className="w-full text-[11px] text-navy">Částka je vyšší, než kolik v budgetu zbývá.</p>}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      </div>
      <p className="text-[11px] text-navy/50">Budget je {kc(tb.perPerson(year))} na člověka v týmu a rok. Bonus se přičte k odměně za zvolený měsíc, až ho schválí HR. Čekající návrhy se z budgetu odečítají hned.</p>
    </section>
  )
}

/** Pro HR: částka na člověka pro rok, budgety všech týmů a schvalování bonusů. */
export function TeamBudgetsAdmin() {
  const isActive = useIsActive()
  const tb = useTeamBudgets(isActive)
  const now = new Date()
  const [year, setYear] = useState(now.getFullYear())
  const [per, setPer] = useState<string | null>(null)
  const all = tb.allBonuses(year)
  const pending = all.filter(b => b.status === 'PENDING')
  const done = all.filter(b => b.status !== 'PENDING')
  const sums = tb.teamLeads.map(tl => ({ tl, ...tb.summary(tl.id, year) }))
  const total = sums.reduce((t, x) => t + x.total, 0)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex border border-[rgba(13,33,79,0.14)] bg-white">
          {[now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1].map(y => (
            <button key={y} type="button" onClick={() => { setYear(y); setPer(null) }} className={`px-3 py-1.5 text-sm font-semibold ${y === year ? 'bg-navy text-white' : 'text-navy/60 hover:text-navy'}`}>{y}</button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-sm text-navy/70">
          Budget na člověka v roce {year}
          <input type="number" min={0} className="h-9 w-28 text-sm border border-[rgba(13,33,79,0.2)] bg-white px-3 text-navy"
            value={per ?? String(tb.perPerson(year))} onChange={e => setPer(e.target.value)}
            onBlur={() => { if (per !== null) { setBudgetPerPerson(year, Math.max(0, Number(per) || 0)); setPer(null) } }} />
          Kč
        </label>
        {tb.perPerson(year) !== DEFAULT_BUDGET_PER_PERSON && <span className="text-[11px] text-navy/50">výchozí {kc(DEFAULT_BUDGET_PER_PERSON)}</span>}
      </div>

      <Strip items={[
        ['Budgety ' + year, kc(total), `${sums.length} ${sums.length === 1 ? 'tým' : 'týmy'}`],
        ['Schváleno', kc(sums.reduce((t, x) => t + x.approved, 0))],
        ['Čeká na schválení', kc(sums.reduce((t, x) => t + x.pending, 0))],
        ['Zbývá', kc(sums.reduce((t, x) => t + x.left, 0))],
      ]} />

      {pending.length > 0 && (
        <div className="bg-white border border-[rgba(13,33,79,0.14)]">
          <div className="px-5 py-3 border-b border-[rgba(13,33,79,0.08)] flex items-center gap-2">
            <p className="font-headline text-navy" style={{ fontWeight: 600 }}>Bonusy ke schválení</p>
            <span className="bg-gold text-navy text-xs font-bold px-2 py-0.5">{pending.length}</span>
          </div>
          <ul className="divide-y divide-[rgba(13,33,79,0.06)]">
            {pending.map(b => (
              <li key={b.id} className="px-5 py-3 flex flex-wrap items-center gap-3">
                <span className="flex-1 min-w-[220px]">
                  <span className="block text-sm font-semibold text-navy">{b.employeeName} — {b.title}</span>
                  <span className="block text-[11px] text-navy/50">Navrhl(a) {b.teamLeadName} · výplata za {MONTHS[b.month - 1]} {b.year}</span>
                </span>
                <span className="font-semibold text-navy tabular-nums">+{kc(b.amount)}</span>
                <button type="button" onClick={() => decideBonus(b.id, 'APPROVED')} className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-navy hover:bg-violet text-white text-xs font-semibold"><Check className="w-3.5 h-3.5" />Schválit</button>
                <button type="button" onClick={() => decideBonus(b.id, 'REJECTED')} className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[rgba(13,33,79,0.2)] hover:border-navy text-navy text-xs font-semibold"><X className="w-3.5 h-3.5" />Zamítnout</button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="bg-white border border-[rgba(13,33,79,0.14)]">
        <div className="grid grid-cols-[1.4fr_80px_repeat(4,1fr)] gap-3 px-5 py-2.5 text-[10px] font-bold uppercase tracking-[0.06em] text-navy/50 border-b border-[rgba(13,33,79,0.08)]">
          <span>Team lead</span><span className="text-center">Lidí</span><span className="text-right">Budget</span><span className="text-right">Schváleno</span><span className="text-right">Čeká</span><span className="text-right">Zbývá</span>
        </div>
        {sums.map(x => (
          <div key={x.tl.id} className="grid grid-cols-[1.4fr_80px_repeat(4,1fr)] gap-3 px-5 py-3 text-sm items-center border-b border-[rgba(13,33,79,0.04)] last:border-0">
            <span className="font-semibold text-navy">{x.tl.name}</span>
            <span className="text-center text-navy/70">{x.team.length}</span>
            <span className="text-right tabular-nums">{kc(x.total)}</span>
            <span className="text-right tabular-nums text-navy/70">{kc(x.approved)}</span>
            <span className="text-right tabular-nums text-navy/70">{kc(x.pending)}</span>
            <span className="text-right tabular-nums font-semibold text-navy">{kc(x.left)}</span>
          </div>
        ))}
      </div>

      {done.length > 0 && (
        <div className="bg-white border border-[rgba(13,33,79,0.14)]">
          <p className="px-5 py-3 border-b border-[rgba(13,33,79,0.08)] font-headline text-navy" style={{ fontWeight: 600 }}>Vyřízené bonusy {year}</p>
          <ul className="divide-y divide-[rgba(13,33,79,0.06)]">
            {done.map(b => (
              <li key={b.id} className="px-5 py-2.5 flex items-center gap-3 text-sm">
                <span className="flex-1 min-w-0 truncate text-navy">{b.employeeName} — {b.title} <span className="text-navy/45 text-[12px]">· {b.teamLeadName} · {MONTHS[b.month - 1]}</span></span>
                <span className="font-semibold text-navy tabular-nums">+{kc(b.amount)}</span>
                <StatusTag s={b.status} />
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="text-[11px] text-navy/50">Budget týmu = částka na člověka × aktivní lidé, které má team lead přiřazené (Admin → Uživatelé → Team lead). Schválený bonus se přičte k odměně za zvolený měsíc.</p>
    </div>
  )
}
