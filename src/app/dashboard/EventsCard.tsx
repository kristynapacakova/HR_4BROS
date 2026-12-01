'use client'

import { useState } from 'react'
import { Plus, Pencil, Trash2, Check, Settings2, CalendarDays, Repeat } from 'lucide-react'
import { DEMO_TEAM } from '@/lib/mock-data'
import { useProfiles } from '@/app/team/teamPeople'
import { useIsActive } from '@/lib/user-status-client'
import {
  useCompanyEvents, saveCompanyEvent, removeCompanyEvent, upcomingEvents, saveSharedCalendar,
  EVENT_KIND_LABEL, type CompanyEvent, type EventKind,
} from '@/lib/company-events-client'

const MS = ['led', 'úno', 'bře', 'dub', 'kvě', 'čvn', 'čvc', 'srp', 'zář', 'říj', 'lis', 'pro']
const KINDS: EventKind[] = ['akce', 'narozeniny', 'zavreno', 'jine']
const fmt = (iso: string) => new Date(iso).toLocaleDateString('cs-CZ', { day: 'numeric', month: 'numeric', year: 'numeric' })

type Draft = Omit<CompanyEvent, 'id' | 'sync'> & { id?: string }
const EMPTY: Draft = { kind: 'akce', title: '', date: '', endDate: '', time: '', place: '', note: '', yearly: false }

/**
 * Kalendář akcí — správa pro HR. Co se tu zadá, zapíše se automaticky do sdíleného Google Kalendáře firmy
 * a ukáže se všem na Dashboardu. Narozeniny se opakují každý rok.
 */
export function EventsCard() {
  const { list, cal } = useCompanyEvents()
  const profiles = useProfiles()
  const isActive = useIsActive()
  const [draft, setDraft] = useState<Draft | null>(null)
  const [showCal, setShowCal] = useState(false)
  const [calDraft, setCalDraft] = useState(cal)
  const [showPast, setShowPast] = useState(false)

  const people = DEMO_TEAM.filter(m => isActive(m.id)).sort((a, b) => a.name.localeCompare(b.name, 'cs'))
  const birthdayOf = (id: string) => {
    const m = DEMO_TEAM.find(x => x.id === id)
    return (profiles[id]?.birthday !== undefined ? profiles[id]?.birthday : m?.birthday) ?? ''
  }
  const set = (p: Partial<Draft>) => setDraft(d => (d ? { ...d, ...p } : d))
  const pickPerson = (id: string) => {
    const m = DEMO_TEAM.find(x => x.id === id)
    const b = birthdayOf(id)
    const y = new Date().getFullYear()
    set({ personId: id, title: m ? `Narozeniny — ${m.name}` : '', date: b ? `${y}${b.slice(4)}` : '' })
  }
  const valid = draft && draft.title.trim() && draft.date && (!draft.endDate || draft.endDate >= draft.date)
  const submit = () => {
    if (!draft || !valid) return
    saveCompanyEvent({ ...draft, title: draft.title.trim(), yearly: draft.kind === 'narozeniny' ? true : draft.yearly, endDate: draft.endDate || undefined, time: draft.time || undefined, place: draft.place?.trim() || undefined, note: draft.note?.trim() || undefined })
    setDraft(null)
  }

  const upcoming = upcomingEvents(list)
  const upcomingIds = new Set(upcoming.map(e => e.id))
  const past = list.filter(e => !upcomingIds.has(e.id)).sort((a, b) => b.date.localeCompare(a.date))

  return (
    <section className="bg-white border border-[rgba(13,33,79,0.14)]">
      <div className="flex flex-wrap items-center gap-3 px-6 py-4 border-b border-[rgba(13,33,79,0.08)]">
        <div className="flex-1 min-w-[220px]">
          <h3 className="font-headline text-navy" style={{ fontWeight: 600 }}>Kalendář akcí · správa</h3>
          <p className="text-xs text-navy/55 mt-0.5 flex items-center gap-1.5">
            <CalendarDays className="w-3.5 h-3.5" />
            Co sem zadáš, zapíše se samo do sdíleného kalendáře <b className="text-navy">{cal.name}</b> a uvidí to všichni na Dashboardu.
          </p>
        </div>
        <button type="button" onClick={() => { setCalDraft(cal); setShowCal(v => !v) }} title="Sdílený kalendář" className="p-2 text-navy/50 hover:text-navy"><Settings2 className="w-4 h-4" /></button>
        {!draft && (
          <button type="button" onClick={() => setDraft({ ...EMPTY })} className="inline-flex items-center gap-1.5 bg-gold text-navy px-3 py-2 text-[12px] font-bold uppercase tracking-[0.06em] hover:bg-navy hover:text-white transition-colors">
            <Plus className="w-3.5 h-3.5" />Přidat akci
          </button>
        )}
      </div>

      {showCal && (
        <div className="px-6 py-4 bg-alice border-b border-[rgba(13,33,79,0.08)] grid sm:grid-cols-[1fr_1.4fr_auto] gap-3 items-end">
          <label className="text-xs text-navy/60">Název kalendáře<input className="input !bg-white mt-1" value={calDraft.name} onChange={e => setCalDraft({ ...calDraft, name: e.target.value })} /></label>
          <label className="text-xs text-navy/60">ID kalendáře v Google<input className="input !bg-white mt-1" value={calDraft.id} onChange={e => setCalDraft({ ...calDraft, id: e.target.value })} placeholder="…@group.calendar.google.com" /></label>
          <button type="button" onClick={() => { saveSharedCalendar(calDraft); setShowCal(false) }} className="bg-navy text-white px-4 py-2 text-sm font-semibold hover:bg-violet">Uložit</button>
          <p className="sm:col-span-3 text-[11px] text-navy/50">Sdílený kalendář firmy v Google Workspace (Nastavení kalendáře → Integrovat kalendář → ID kalendáře). Portál do něj akce zapisuje, upravuje i maže.</p>
        </div>
      )}

      {draft && (
        <div className="px-6 py-5 bg-alice border-b border-[rgba(13,33,79,0.08)] space-y-3">
          <div className="flex flex-wrap border border-[rgba(13,33,79,0.14)] bg-white w-fit">
            {KINDS.map(k => (
              <button key={k} type="button" onClick={() => set(k === 'narozeniny' ? { kind: k, yearly: true } : { kind: k, personId: undefined, ...(draft.kind === 'narozeniny' ? { title: '', date: '', yearly: false } : {}) })}
                className={`px-3 py-1.5 text-sm font-semibold ${draft.kind === k ? 'bg-navy text-white' : 'text-navy/60 hover:text-navy'}`}>{EVENT_KIND_LABEL[k]}</button>
            ))}
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {draft.kind === 'narozeniny' && (
              <label className="text-xs text-navy/60">Kdo slaví
                <select className="input !bg-white mt-1" value={draft.personId ?? ''} onChange={e => pickPerson(e.target.value)}>
                  <option value="">Vyber člověka…</option>
                  {people.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
                </select>
              </label>
            )}
            <label className={`text-xs text-navy/60 ${draft.kind === 'narozeniny' ? '' : 'sm:col-span-2'}`}>Název
              <input className="input !bg-white mt-1" value={draft.title} onChange={e => set({ title: e.target.value })} placeholder={draft.kind === 'zavreno' ? 'Kancelář zavřená — svátky' : 'Grilovačka na terase'} />
            </label>
            <label className="text-xs text-navy/60">{draft.kind === 'narozeniny' ? 'Datum narozenin' : 'Datum'}
              <input type="date" className="input !bg-white mt-1" value={draft.date} onChange={e => set({ date: e.target.value })} />
            </label>
            {draft.kind !== 'narozeniny' && (
              <label className="text-xs text-navy/60">Do (vícedenní)
                <input type="date" className="input !bg-white mt-1" value={draft.endDate ?? ''} min={draft.date} onChange={e => set({ endDate: e.target.value })} />
              </label>
            )}
            {draft.kind !== 'narozeniny' && draft.kind !== 'zavreno' && (
              <>
                <label className="text-xs text-navy/60">Čas <span className="text-navy/40">(prázdné = celý den)</span>
                  <input type="time" className="input !bg-white mt-1" value={draft.time ?? ''} onChange={e => set({ time: e.target.value })} />
                </label>
                <label className="text-xs text-navy/60 sm:col-span-2">Místo
                  <input className="input !bg-white mt-1" value={draft.place ?? ''} onChange={e => set({ place: e.target.value })} placeholder="Kancelář Křídlovická" />
                </label>
              </>
            )}
            <label className="text-xs text-navy/60 sm:col-span-2 lg:col-span-4">Poznámka pro kolegy <span className="text-navy/40">(propíše se do popisu v kalendáři)</span>
              <input className="input !bg-white mt-1" value={draft.note ?? ''} onChange={e => set({ note: e.target.value })} />
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {draft.kind === 'narozeniny'
              ? <span className="text-xs text-navy/55 inline-flex items-center gap-1"><Repeat className="w-3.5 h-3.5" />Narozeniny se v kalendáři opakují každý rok</span>
              : <label className="text-xs text-navy/70 inline-flex items-center gap-2"><input type="checkbox" checked={!!draft.yearly} onChange={e => set({ yearly: e.target.checked })} />Opakovat každý rok</label>}
            <span className="flex-1" />
            <button type="button" onClick={() => setDraft(null)} className="px-3 py-2 text-sm text-navy/60 hover:text-navy">Zrušit</button>
            <button type="button" onClick={submit} disabled={!valid} className="bg-navy text-white px-4 py-2 text-sm font-semibold hover:bg-violet disabled:opacity-40">
              {draft.id ? 'Uložit změny' : 'Uložit a poslat do kalendáře'}
            </button>
          </div>
        </div>
      )}

      {upcoming.length === 0 && !draft && <p className="px-6 py-8 text-center text-sm text-navy/50">Zatím žádné akce. Přidej první — objeví se ve sdíleném kalendáři i na Dashboardu.</p>}
      <ul className="divide-y divide-[rgba(13,33,79,0.06)]">
        {[...upcoming, ...(showPast ? past.map(e => ({ ...e, on: e.date })) : [])].map(e => {
          const d = new Date(e.on)
          const isPast = !upcomingIds.has(e.id)
          return (
            <li key={e.id} className={`flex items-center gap-4 px-6 py-3 ${isPast ? 'opacity-50' : ''}`}>
              <span className="bg-alice text-navy w-12 py-1.5 text-center leading-none flex-shrink-0">
                <span className="block font-headline text-[18px]" style={{ fontWeight: 600 }}>{d.getDate()}</span>
                <span className="block text-[10px] font-bold uppercase tracking-[0.08em] mt-0.5">{MS[d.getMonth()]}</span>
              </span>
              <span className="flex-1 min-w-0">
                <span className="block text-sm font-semibold text-navy truncate">{e.title}</span>
                <span className="block text-[11px] text-navy/55 truncate">
                  {EVENT_KIND_LABEL[e.kind]}
                  {e.endDate ? ` · do ${fmt(e.endDate)}` : ''}
                  {e.time ? ` · ${e.time}` : e.kind !== 'narozeniny' ? ' · celý den' : ''}
                  {e.place ? ` · ${e.place}` : ''}
                  {e.yearly ? ' · každý rok' : ''}
                </span>
              </span>
              <span className="w-32 text-right flex-shrink-0">
                {e.sync.status === 'synced'
                  ? <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-navy/55"><Check className="w-3 h-3" />V kalendáři</span>
                  : <span className="text-[10px] font-bold uppercase tracking-[0.06em] bg-gold text-navy px-1.5 py-0.5">Odesílám…</span>}
              </span>
              <span className="flex items-center gap-1 flex-shrink-0">
                <button type="button" title="Upravit" onClick={() => { const { sync: _s, on: _o, ...rest } = e; void _s; void _o; setDraft({ ...EMPTY, ...rest }) }} className="p-1.5 text-navy/45 hover:text-navy"><Pencil className="w-4 h-4" /></button>
                <button type="button" title="Smazat z portálu i z kalendáře" onClick={() => { if (confirm(`Smazat „${e.title}“ z portálu i ze sdíleného kalendáře?`)) removeCompanyEvent(e.id) }} className="p-1.5 text-navy/45 hover:text-navy"><Trash2 className="w-4 h-4" /></button>
              </span>
            </li>
          )
        })}
      </ul>
      {past.length > 0 && (
        <button type="button" onClick={() => setShowPast(v => !v)} className="w-full px-6 py-2.5 text-xs font-semibold text-navy/55 hover:text-violet border-t border-[rgba(13,33,79,0.08)]">
          {showPast ? 'Skrýt proběhlé' : `Zobrazit proběhlé (${past.length})`}
        </button>
      )}
    </section>
  )
}
