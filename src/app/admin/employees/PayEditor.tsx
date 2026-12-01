'use client'

import { useState } from 'react'
import { Pencil, Trash2, Plus } from 'lucide-react'
import { usePayTerms, setPayTerm, removePayTerm, monthlyFromHourly, hourlyFromMonthly, type PayTerm } from '@/lib/pay-client'

const MONTHS = ['leden', 'únor', 'březen', 'duben', 'květen', 'červen', 'červenec', 'srpen', 'září', 'říjen', 'listopad', 'prosinec']
const kc = (n: number) => new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: 0 }).format(n) + ' Kč'
const fromLabel = (ym: string) => { const [y, m] = ym.split('-').map(Number); return `${MONTHS[m - 1]} ${y}` }
const nextMonth = () => { const d = new Date(); d.setMonth(d.getMonth() + 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` }

type Draft = { from: string; fixedFrom: boolean; entered: 'monthly' | 'hourly'; value: string; hours: string; note: string }

/**
 * Odměna v Admin → Uživatelé: nástupní odměna a změny „platí od měsíce“.
 * Zadává se měsíční částka (mzda / paušál), nebo hodinovka — druhé se dopočítá z úvazku v hodinách.
 * Změna se hned propíše do výplat, faktur OSVČ a Přehledu odměn.
 */
export function PayEditor({ person }: { person: { id: string; employmentType: string; monthlyHours?: number | null } }) {
  const { terms } = usePayTerms()
  const list = terms(person.id)
  const isICO = person.employmentType === 'ICO'
  const monthlyLabel = isICO ? 'Paušál měsíčně' : 'Hrubá mzda měsíčně'
  const nowKey = new Date().toISOString().slice(0, 7)
  const current = [...list].reverse().find(t => t.from <= nowKey) ?? list[0]
  const [draft, setDraft] = useState<Draft | null>(null)

  const open = (t?: PayTerm) => {
    const base = t ?? current
    setDraft({
      from: t ? t.from : nextMonth(), fixedFrom: !!t,
      entered: base?.entered ?? (isICO ? 'hourly' : 'monthly'),
      value: String(base ? (base.entered === 'hourly' ? base.hourly : base.monthly) : ''),
      hours: String(base?.hours ?? person.monthlyHours ?? 160), note: t?.note ?? '',
    })
  }
  const v = Number(draft?.value) || 0
  const h = Number(draft?.hours) || 0
  const monthly = draft?.entered === 'hourly' ? monthlyFromHourly(v, h) : v
  const hourly = draft?.entered === 'hourly' ? v : hourlyFromMonthly(v, h)
  const valid = draft && draft.from && v > 0 && h > 0
  const save = () => {
    if (!draft || !valid) return
    setPayTerm(person.id, { from: draft.from, monthly, hours: h, hourly, entered: draft.entered, note: draft.note.trim() || undefined })
    setDraft(null)
  }

  const inp = 'h-9 text-sm border border-[rgba(13,33,79,0.2)] bg-white px-3 text-navy focus:outline-none focus:border-violet'
  return (
    <div className="ml-12 mt-2 bg-white border border-[rgba(13,33,79,0.1)]">
      <div className="flex flex-wrap items-center gap-3 px-4 py-2.5 border-b border-[rgba(13,33,79,0.08)]">
        <span className="text-[10px] font-bold uppercase tracking-[0.06em] text-navy/55">Odměna</span>
        {current && <span className="text-sm text-navy"><b>{kc(current.monthly)}</b> měsíčně · {current.hours} h · {kc(current.hourly)}/h</span>}
        <span className="flex-1" />
        {!draft && (
          <button type="button" onClick={() => open()} className="inline-flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-[0.06em] text-navy hover:text-violet">
            <Plus className="w-3.5 h-3.5" />Změnit odměnu od…
          </button>
        )}
      </div>

      {draft && (
        <div className="px-4 py-3 bg-alice/60 border-b border-[rgba(13,33,79,0.08)] space-y-3">
          <div className="flex flex-wrap items-end gap-3">
            <label className="block">
              <span className="block text-[10px] font-bold uppercase tracking-[0.06em] text-navy/55 mb-1">{draft.fixedFrom && list[0]?.from === draft.from ? 'Nástup — platí od' : 'Platí od'}</span>
              <input type="month" className={inp} value={draft.from} disabled={draft.fixedFrom} onChange={e => setDraft({ ...draft, from: e.target.value })} />
            </label>
            <div>
              <span className="block text-[10px] font-bold uppercase tracking-[0.06em] text-navy/55 mb-1">Zadám</span>
              <div className="flex border border-[rgba(13,33,79,0.2)] bg-white h-9">
                {(['monthly', 'hourly'] as const).map(k => (
                  <button key={k} type="button" onClick={() => setDraft({ ...draft, entered: k, value: String(k === 'hourly' ? hourly || '' : monthly || '') })}
                    className={`px-3 text-sm font-semibold ${draft.entered === k ? 'bg-navy text-white' : 'text-navy/60 hover:text-navy'}`}>
                    {k === 'monthly' ? (isICO ? 'Paušál' : 'Mzdu') : 'Hodinovku'}
                  </button>
                ))}
              </div>
            </div>
            <label className="block">
              <span className="block text-[10px] font-bold uppercase tracking-[0.06em] text-navy/55 mb-1">{draft.entered === 'monthly' ? `${monthlyLabel} (Kč)` : 'Hodinovka (Kč/h)'}</span>
              <input type="number" min={0} className={`${inp} w-36`} value={draft.value} onChange={e => setDraft({ ...draft, value: e.target.value })} autoFocus />
            </label>
            <label className="block">
              <span className="block text-[10px] font-bold uppercase tracking-[0.06em] text-navy/55 mb-1">Úvazek (h / měsíc)</span>
              <input type="number" min={1} className={`${inp} w-24`} value={draft.hours} onChange={e => setDraft({ ...draft, hours: e.target.value })} />
            </label>
            <p className="pb-2 text-sm text-navy/70">
              = {draft.entered === 'monthly' ? <><b className="text-navy">{kc(hourly)}</b> / h</> : <><b className="text-navy">{kc(monthly)}</b> měsíčně</>}
            </p>
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <label className="block flex-1 min-w-[220px]">
              <span className="block text-[10px] font-bold uppercase tracking-[0.06em] text-navy/55 mb-1">Poznámka (nepovinné)</span>
              <input className={`${inp} w-full`} value={draft.note} onChange={e => setDraft({ ...draft, note: e.target.value })} placeholder="např. roční navýšení" />
            </label>
            <button type="button" onClick={() => setDraft(null)} className="h-9 px-3 text-sm text-navy/60 hover:text-navy">Zrušit</button>
            <button type="button" onClick={save} disabled={!valid} className="h-9 bg-navy text-white px-4 text-sm font-semibold hover:bg-violet disabled:opacity-40">Uložit</button>
          </div>
          {!isICO && <p className="text-[11px] text-navy/50">Po změně mzdy je potřeba vystavit nový mzdový výměr — objeví se jako úkol v Přehledu smluv a na Dashboardu.</p>}
        </div>
      )}

      <ul className="divide-y divide-[rgba(13,33,79,0.06)] text-sm">
        {[...list].reverse().map((t, i, arr) => {
          const first = i === arr.length - 1
          const future = t.from > nowKey
          const isCurrent = t === current
          return (
            <li key={t.from} className="grid grid-cols-[150px_1fr_110px_110px_56px] gap-3 items-center px-4 py-2">
              <span className="text-navy">
                <span className="capitalize">{fromLabel(t.from)}</span>
                {first && <span className="ml-1.5 text-[10px] font-bold uppercase tracking-[0.06em] text-navy/45">nástup</span>}
                {future && <span className="ml-1.5 text-[10px] font-bold uppercase tracking-[0.06em] bg-gold text-navy px-1">od</span>}
                {isCurrent && !first && <span className="ml-1.5 text-[10px] font-bold uppercase tracking-[0.06em] text-navy/45">platí</span>}
              </span>
              <span className="text-navy"><b className={t.entered === 'monthly' ? '' : 'font-normal'}>{kc(t.monthly)}</b>{t.note && <span className="text-navy/45 text-[12px]"> · {t.note}</span>}</span>
              <span className="text-navy/70 text-right tabular-nums">{t.hours} h</span>
              <span className="text-navy/70 text-right tabular-nums"><b className={t.entered === 'hourly' ? 'text-navy' : 'font-normal'}>{kc(t.hourly)}</b>/h</span>
              <span className="flex justify-end gap-1">
                <button type="button" title="Upravit" onClick={() => open(t)} className="p-1 text-navy/40 hover:text-navy"><Pencil className="w-3.5 h-3.5" /></button>
                {!first && <button type="button" title="Smazat změnu" onClick={() => { if (confirm(`Smazat změnu odměny od ${fromLabel(t.from)}?`)) removePayTerm(person.id, t.from) }} className="p-1 text-navy/40 hover:text-navy"><Trash2 className="w-3.5 h-3.5" /></button>}
              </span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
