'use client'

import { useMemo, useState } from 'react'
import { ArrowDownRight, ArrowUpRight } from 'lucide-react'
import { DEMO_TEAM } from '@/lib/mock-data'
import { Avatar, personView, useProfiles } from '@/app/team/teamPeople'
import { useActiveInMonth } from '@/lib/user-status-client'
import { usePayTerms } from '@/lib/pay-client'
import type { PayslipRow } from './OdmenyTabs'

const MONTHS = ['leden', 'únor', 'březen', 'duben', 'květen', 'červen', 'červenec', 'srpen', 'září', 'říjen', 'listopad', 'prosinec']
const MS = ['led', 'úno', 'bře', 'dub', 'kvě', 'čvn', 'čvc', 'srp', 'zář', 'říj', 'lis', 'pro']
const TYPE: Record<string, string> = { HPP: 'HPP', DPP: 'DPP', DPC: 'DPČ', ICO: 'OSVČ' }
const TYPE_ORDER = ['HPP', 'DPC', 'DPP', 'ICO']
const kc = (n: number) => new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: 0 }).format(Math.round(n)) + ' Kč'
const short = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(2).replace('.', ',')} mil.` : `${Math.round(n / 1000)} tis.`)
const pct = (a: number, b: number) => (b ? Math.round(((a - b) / b) * 100) : 0)

/**
 * Přehled odměn: pruh s čísly za období (rok nebo měsíc), klikací graf měsíců a lidé po typech spolupráce.
 * Měsíce po deaktivaci uživatele se nepočítají (Admin → Uživatelé).
 */
export function OdmenyOverview({ rows: all }: { rows: PayslipRow[] }) {
  const profiles = useProfiles()
  const activeInMonth = useActiveInMonth()
  const pay = usePayTerms()
  // částky podle odměny nastavené v Admin → Uživatelé (platí od měsíce)
  const rowsAll = all.filter(r => activeInMonth(r.personId, r.year, r.month)).map(r => ({ ...r, ...pay.amountsFor(r.personId, r.employmentType, r.year, r.month, r) }))
  const years = Array.from(new Set(rowsAll.map(r => r.year))).sort((a, b) => b - a)
  const [year, setYear] = useState(years[0])
  const [type, setType] = useState('ALL')
  const lastPaidOf = (y: number) => Math.max(...rowsAll.filter(r => r.year === y && !r.planned).map(r => r.month), 0) || null
  const [month, setMonth] = useState<number | null>(() => lastPaidOf(years[0]))
  const rows = rowsAll.filter(r => r.year === year && (type === 'ALL' || r.employmentType === type))

  const byMonth = useMemo(() => Array.from({ length: 12 }, (_, i) => {
    const r = rows.filter(x => x.month === i + 1)
    return { gross: r.reduce((s, x) => s + x.grossAmount, 0), people: r.length, planned: r.length > 0 && r.every(x => x.planned) }
  }), [rows])

  const sel = month === null ? rows : rows.filter(r => r.month === month)
  const prev = month && month > 1 ? rows.filter(r => r.month === month - 1) : []
  const gross = sel.reduce((s, r) => s + r.grossAmount, 0)
  const net = sel.reduce((s, r) => s + r.netAmount, 0)
  const prevGross = prev.reduce((s, r) => s + r.grossAmount, 0)
  const people = new Set(sel.map(r => r.personId)).size
  const max = Math.max(...byMonth.map(m => m.gross), 1)
  const label = month === null ? `rok ${year}` : `${MONTHS[month - 1]} ${year}`
  const plannedPeriod = sel.length > 0 && sel.every(r => r.planned)
  const persons = Array.from(new Set(sel.map(r => r.personId))).map(id => {
    const r = sel.filter(x => x.personId === id)
    const m = DEMO_TEAM.find(x => x.id === id)
    return {
      id, m, name: m?.name ?? r[0].name,
      employmentType: m?.employmentType ?? r[0].employmentType,
      gross: r.reduce((s, x) => s + x.grossAmount, 0), net: r.reduce((s, x) => s + x.netAmount, 0),
      planned: r.every(x => x.planned),
    }
  })

  return (
    <div className="space-y-4">
      {/* filtry: rok, typ */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex border border-[rgba(13,33,79,0.14)] bg-white">
          {years.map(y => <button key={y} type="button" onClick={() => { setYear(y); setMonth(lastPaidOf(y)) }} className={`px-3 py-1.5 text-sm font-semibold ${y === year ? 'bg-navy text-white' : 'text-navy/60 hover:text-navy'}`}>{y}</button>)}
        </div>
        <div className="flex border border-[rgba(13,33,79,0.14)] bg-white">
          {['ALL', ...TYPE_ORDER.filter(t => rowsAll.some(r => r.employmentType === t))].map(t => (
            <button key={t} type="button" onClick={() => setType(t)} className={`px-3 py-1.5 text-sm font-semibold ${t === type ? 'bg-navy text-white' : 'text-navy/60 hover:text-navy'}`}>{t === 'ALL' ? 'Všichni' : TYPE[t]}</button>
          ))}
        </div>
      </div>

      {/* pruh s čísly za období */}
      <div className="bg-navy text-white grid grid-cols-2 lg:grid-cols-4">
        {[
          ['Období', <span key="l" className="capitalize">{label}</span>, plannedPeriod ? 'plán — ještě nevyplaceno' : null],
          ['Hrubé', kc(gross), month && prevGross ? 'diff' : null],
          ['Čisté / k výplatě', kc(net), null],
          ['Lidí', String(people), null],
        ].map(([l, v, sub], i) => (
          <div key={i} className={`px-6 py-5 ${i ? 'lg:border-l border-white/10' : ''}`}>
            <p className="kicker text-gold">{l}</p>
            <p className="font-headline text-[20px] xl:text-[26px] leading-tight mt-1 whitespace-nowrap" style={{ fontWeight: 600 }}>{v}</p>
            {sub === 'diff' && month && (
              <p className="text-xs text-white/60 mt-0.5 inline-flex items-center gap-1">{gross >= prevGross ? <ArrowUpRight className="w-3.5 h-3.5" /> : <ArrowDownRight className="w-3.5 h-3.5" />}{pct(gross, prevGross)} % proti {MS[month - 2]}</p>
            )}
            {sub && sub !== 'diff' && <p className="text-xs text-white/60 mt-0.5">{sub}</p>}
          </div>
        ))}
      </div>

      {/* graf měsíců — klikací */}
      <div className="bg-white border border-[rgba(13,33,79,0.14)] p-5">
        <div className="flex items-center justify-between mb-3">
          <p className="font-headline text-navy" style={{ fontWeight: 600 }}>Hrubé po měsících</p>
          <button type="button" onClick={() => setMonth(null)} className={`text-xs font-semibold px-2 py-1 ${month === null ? 'bg-navy text-white' : 'text-navy/55 hover:text-violet'}`}>Celý rok</button>
        </div>
        <div className="grid grid-cols-12 gap-2 items-end h-44">
          {byMonth.map((m, i) => {
            const on = month === i + 1
            return (
              <button key={i} type="button" disabled={!m.people} onClick={() => setMonth(on ? null : i + 1)} className="h-full flex flex-col justify-end items-stretch group disabled:opacity-30" title={`${MONTHS[i]}: ${kc(m.gross)}`}>
                <span className={`block text-[10px] text-center mb-1 ${on ? 'text-navy font-bold' : 'text-navy/40'}`}>{m.people ? short(m.gross) : ''}</span>
                <span className={`block transition-colors ${on ? 'bg-gold' : m.planned ? 'bg-[#c9d3ee] group-hover:bg-violet/60' : 'bg-navy group-hover:bg-violet'}`} style={{ height: `${Math.max(3, (m.gross / max) * 100)}%` }} />
                <span className={`block text-[11px] text-center mt-1.5 capitalize ${on ? 'text-navy font-bold' : 'text-navy/55'}`}>{MS[i]}</span>
              </button>
            )
          })}
        </div>
        <p className="text-[11px] text-navy/45 mt-3">Klikni na měsíc · světlé sloupce = plán (ještě nevyplaceno) · u OSVČ je částka fakturace (čistá = hrubá)</p>
      </div>

      {/* lidé po typech spolupráce */}
      {persons.length === 0 && <p className="bg-white border border-[rgba(13,33,79,0.14)] px-5 py-8 text-center text-sm text-navy/50">Za {label} nejsou žádné výplaty.</p>}
      <div className="grid lg:grid-cols-2 gap-4">
        {TYPE_ORDER.filter(t => persons.some(p => p.employmentType === t)).map(t => {
          const list = persons.filter(p => p.employmentType === t).sort((a, b) => b.gross - a.gross)
          const sumGross = list.reduce((s, p) => s + p.gross, 0)
          return (
            <section key={t} className="bg-white border border-[rgba(13,33,79,0.14)]">
              <div className="flex items-center gap-3 px-5 py-3 border-b border-[rgba(13,33,79,0.08)]">
                <span className="font-headline text-navy" style={{ fontWeight: 600 }}>{TYPE[t]}</span>
                <span className="text-xs text-navy/50">{list.length} {list.length === 1 ? 'člověk' : list.length < 5 ? 'lidé' : 'lidí'}</span>
                <span className="ml-auto font-semibold text-navy">{kc(sumGross)}</span>
              </div>
              <ul className="divide-y divide-[rgba(13,33,79,0.06)]">
                {list.map(p => (
                  <li key={p.id} className="flex items-center gap-3 px-5 py-2.5">
                    {p.m ? <Avatar p={personView(p.m, profiles[p.m.id])} size={30} fontSize={11} /> : <span className="w-[30px]" />}
                    <span className="flex-1 min-w-0 text-sm text-navy truncate">{p.name}</span>
                    {p.planned && <span className="text-[10px] font-bold uppercase tracking-[0.06em] bg-gold text-navy px-1.5 py-0.5">plán</span>}
                    <span className="text-sm font-semibold text-navy w-28 text-right tabular-nums">{kc(p.net)}</span>
                    <span className="text-xs text-navy/45 w-28 text-right tabular-nums">hrubá {kc(p.gross)}</span>
                  </li>
                ))}
              </ul>
            </section>
          )
        })}
      </div>
    </div>
  )
}
