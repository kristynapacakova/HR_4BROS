'use client'

import { useEffect, useState } from 'react'
import { termAt } from '@/lib/pay-client'
import { useSickRules, computeSick, paidWorkDays, saveSickRules, SICK_RULES_DEFAULT, type SickRules } from '@/lib/sick-rules-client'

const kc = (n: number) => new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: 0 }).format(Math.round(n)) + ' Kč'
const num = (n: number, d = 2) => new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: d }).format(n)

/**
 * Kalkulačka srážky za nemoc pro HR — u neschopenky a u „Srážka — nemoc“. Stejně pro zaměstnance i OSVČ.
 * Údaje se předvyplní (odměna člověka, pracovní dny, pravidla roku), HR je zkontroluje / přepíše a výsledek použije.
 */
export function SickCalculator({ personId, from, to, onUse }: { personId: string; from: string; to: string; onUse: (amount: number) => void }) {
  const { rulesFor } = useSickRules()
  const year = Number((from || new Date().toISOString()).slice(0, 4))
  const rules = rulesFor(year)
  const term = from && personId ? termAt(personId, year, Number(from.slice(5, 7))) : null
  const pw = paidWorkDays(from, to, rules.employerDays)
  const [hourly, setHourly] = useState('')
  const [hpd, setHpd] = useState('')
  const [days, setDays] = useState('')
  const [rate, setRate] = useState('')
  // předvyplnit při změně člověka / dat / pravidel
  useEffect(() => {
    setHourly(term ? String(term.hourly) : '')
    setHpd(term ? String(Math.round((term.hours / 21.75) * 100) / 100) : '8')
    setDays(String(pw.paid))
    setRate(String(Math.round(rules.compensationRate * 100)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [personId, from, to, term?.hourly, term?.hours, rules.employerDays, rules.compensationRate])

  const r = computeSick(Number(hourly) || 0, Number(hpd) || 0, Number(days) || 0, { ...rules, compensationRate: (Number(rate) || 0) / 100 })
  const inp = 'h-8 w-full text-sm border border-[rgba(13,33,79,0.2)] bg-white px-2 text-navy focus:outline-none focus:border-violet'
  const lbl = 'block text-[10px] font-bold uppercase tracking-[0.06em] text-navy/55 mb-1'

  if (!from || !to) return <p className="text-[11px] text-navy/50">Vyplň od–do a ukáže se kalkulačka srážky.</p>
  return (
    <div className="border border-[rgba(13,33,79,0.14)] bg-white">
      <div className="px-3 py-2 border-b border-[rgba(13,33,79,0.08)] flex items-center gap-2">
        <span className="text-[10px] font-bold uppercase tracking-[0.06em] text-navy/55">Kalkulačka srážky za nemoc</span>
        <span className="text-[11px] text-navy/45">pravidla {year} · firma hradí prvních {rules.employerDays} dní</span>
      </div>
      <div className="p-3 grid grid-cols-2 sm:grid-cols-4 gap-2">
        <label><span className={lbl}>Hodinovka (Kč/h)</span><input type="number" className={inp} value={hourly} onChange={e => setHourly(e.target.value)} /></label>
        <label><span className={lbl}>Hodin za den</span><input type="number" step="0.01" className={inp} value={hpd} onChange={e => setHpd(e.target.value)} /></label>
        <label><span className={lbl}>Pracovní dny k náhradě</span><input type="number" className={inp} value={days} onChange={e => setDays(e.target.value)} /></label>
        <label><span className={lbl}>Náhrada (%)</span><input type="number" className={inp} value={rate} onChange={e => setRate(e.target.value)} /></label>
      </div>
      <div className="px-3 pb-3 text-[12px] text-navy space-y-0.5">
        <p className="text-[11px] text-navy/50 pb-1">
          {term ? <>Z odměny: {kc(term.monthly)} / {term.hours} h → {kc(term.hourly)}/h, den = {term.hours} / 21,75 h. </> : 'Odměna člověka není nastavená — doplň hodinovku. '}
          Pracovní dny bez víkendů a svátků: {pw.total} celkem, z toho {pw.paid} v prvních {rules.employerDays} dnech{pw.total > pw.paid ? ' (zbytek platí ČSSZ)' : ''}.
        </p>
        <p className="flex justify-between"><span>Běžná odměna za {days || 0} dní ({num(Number(hourly) || 0)} × {num(Number(hpd) || 0)} h × {days || 0})</span><b>{kc(r.normalTotal)}</b></p>
        <p className="flex justify-between"><span>Redukovaný průměr → náhrada {rate || 0} %</span><span>{num(r.reduced)} → <b>{num(r.compensationHourly)} Kč/h</b></span></p>
        <p className="flex justify-between"><span>Náhrada od firmy</span><b>{kc(r.compensationTotal)}</b></p>
        <p className="flex justify-between items-center pt-1.5 mt-1 border-t border-[rgba(13,33,79,0.08)]">
          <span className="font-semibold">Srážka</span>
          <span className="flex items-center gap-3"><b className="text-[14px]">−{kc(Math.max(0, r.deduction))}</b>
            <button type="button" onClick={() => onUse(Math.max(0, Math.round(r.deduction)))} className="bg-navy text-white px-3 py-1 text-[11px] font-semibold hover:bg-violet">Použít</button></span>
        </p>
      </div>
    </div>
  )
}

/** HR: pravidla výpočtu nemoci pro rok (redukční hranice, % náhrady, kolik dní hradí firma). */
export function SickRulesSettings() {
  const { rulesFor, customYears } = useSickRules()
  const [open, setOpen] = useState(false)
  const [year, setYear] = useState(new Date().getFullYear())
  const [d, setD] = useState<SickRules | null>(null)
  const cur = d ?? rulesFor(year)
  const setBand = (i: number, k: 'limit' | 'rate', v: number) => setD({ ...cur, bands: cur.bands.map((b, j) => (j === i ? { ...b, [k]: v } : b)) })
  const inp = 'h-8 w-24 text-sm border border-[rgba(13,33,79,0.2)] bg-white px-2 text-navy'
  return (
    <div className="bg-white border border-[rgba(13,33,79,0.14)]">
      <button type="button" onClick={() => setOpen(o => !o)} className="w-full px-5 py-3 flex items-center gap-3 text-left">
        <span className="font-headline text-navy flex-1" style={{ fontWeight: 600 }}>Pravidla výpočtu nemoci</span>
        <span className="text-[11px] text-navy/50">redukční hranice a náhrada po rocích · {customYears.length ? `nastaveno: ${customYears.join(', ')}` : 'výchozí 2026'}</span>
        <span className="text-navy/40 text-sm">{open ? '▲' : '▼'}</span>
      </button>
      {open && (
        <div className="px-5 pb-4 space-y-3 border-t border-[rgba(13,33,79,0.08)] pt-3">
          <div className="flex items-center gap-3 text-sm text-navy/70">
            Rok
            <select className="h-8 border border-[rgba(13,33,79,0.2)] bg-white px-2 text-navy" value={year} onChange={e => { setYear(Number(e.target.value)); setD(null) }}>
              {[year - 1, year, year + 1].filter((y, i, a) => a.indexOf(y) === i).sort().map(y => <option key={y} value={y}>{y}</option>)}
            </select>
            <span className="text-[11px] text-navy/45">Hodnoty každý rok zveřejňuje MPSV (redukční hranice pro náhradu mzdy).</span>
          </div>
          <div className="grid sm:grid-cols-3 gap-3">
            {cur.bands.map((b, i) => (
              <div key={i} className="bg-alice/60 p-3 text-xs text-navy/70 space-y-1.5">
                <p className="font-semibold text-navy">{i + 1}. redukční hranice</p>
                <label className="flex items-center justify-between gap-2">do (Kč/h)<input type="number" step="0.01" className={inp} value={b.limit} onChange={e => setBand(i, 'limit', Number(e.target.value))} /></label>
                <label className="flex items-center justify-between gap-2">započítá se (%)<input type="number" className={inp} value={Math.round(b.rate * 100)} onChange={e => setBand(i, 'rate', Number(e.target.value) / 100)} /></label>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs text-navy/70">
            <label className="flex items-center gap-2">Náhrada z redukovaného průměru (%)<input type="number" className={inp} value={Math.round(cur.compensationRate * 100)} onChange={e => setD({ ...cur, compensationRate: Number(e.target.value) / 100 })} /></label>
            <label className="flex items-center gap-2">Firma hradí prvních (dní)<input type="number" className={inp} value={cur.employerDays} onChange={e => setD({ ...cur, employerDays: Number(e.target.value) })} /></label>
            <span className="flex-1" />
            <button type="button" onClick={() => setD({ ...SICK_RULES_DEFAULT })} className="text-navy/55 hover:text-navy">Výchozí 2026</button>
            <button type="button" disabled={!d} onClick={() => { if (d) { saveSickRules(year, d); setD(null) } }} className="bg-navy text-white px-4 py-1.5 font-semibold hover:bg-violet disabled:opacity-40">Uložit pro {year}</button>
          </div>
          <p className="text-[11px] text-navy/45">Platí pro zaměstnance i OSVČ. Používá je kalkulačka u neschopenek a srážek i kalkulačka v Pravidlech. Rok bez vlastních hodnot přebírá poslední nastavený.</p>
        </div>
      )}
    </div>
  )
}
