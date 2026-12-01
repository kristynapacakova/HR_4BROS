'use client'

import { useEffect, useState } from 'react'

/**
 * Kalendář akcí — zdrojem je HR portál. HR zadá akci (firemní akce, narozeniny, zavřená kancelář…)
 * a ta se automaticky zapíše do sdíleného Google Kalendáře firmy, který mají všichni.
 *
 * Demo: akce v localStorage, zápis do Google je simulovaný (stav „odesílám“ → „v kalendáři“).
 * Ostrá verze: server po uložení zavolá Google Calendar API
 *   events.insert / events.patch / events.delete do kalendáře SHARED_CALENDAR.id
 *   (service account s delegací na Workspace, scope calendar.events),
 *   celodenní akce = start.date / end.date, narozeniny = RRULE:FREQ=YEARLY,
 *   do akce uložit extendedProperties.private.portalId a googleEventId zpět do DB.
 */

export type EventKind = 'akce' | 'narozeniny' | 'zavreno' | 'jine'

export const EVENT_KIND_LABEL: Record<EventKind, string> = {
  akce: 'Firemní akce',
  narozeniny: 'Narozeniny',
  zavreno: 'Zavřená kancelář',
  jine: 'Jiné',
}

export interface CompanyEvent {
  id: string
  kind: EventKind
  title: string
  /** YYYY-MM-DD */
  date: string
  /** poslední den u vícedenní akce (YYYY-MM-DD) */
  endDate?: string
  /** HH:MM, prázdné = celý den */
  time?: string
  place?: string
  note?: string
  /** u narozenin — kdo slaví */
  personId?: string
  /** opakovat každý rok (narozeniny automaticky) */
  yearly?: boolean
  createdBy?: string
  sync: { status: 'pending' | 'synced'; googleEventId?: string; syncedAt?: string }
}

export interface SharedCalendar {
  name: string
  /** ID Google kalendáře (…@group.calendar.google.com) */
  id: string
}

const KEY = 'fb-company-events-v2'
const CAL_KEY = 'fb-shared-calendar'
export const COMPANY_EVENTS_CHANGED = 'fb-company-events-changed'
export const SHARED_CALENDAR_DEFAULT: SharedCalendar = { name: 'Four Bros Akce', id: 'akce-fourbros@group.calendar.google.com' }

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

function seed(): CompanyEvent[] {
  const y = new Date().getFullYear()
  const s = (id: string, kind: EventKind, title: string, date: string, extra: Partial<CompanyEvent> = {}): CompanyEvent =>
    ({ id, kind, title, date, ...extra, sync: { status: 'synced', googleEventId: `demo${id}`, syncedAt: `${y}-11-20T09:00:00` } })
  return [
    s('e1', 'akce', 'Snídaně s celou firmou', `${y}-12-03`, { time: '09:00', place: 'Kancelář Křídlovická' }),
    s('e2', 'akce', 'Vánoční večírek 4Bros', `${y}-12-18`, { time: '18:00', place: 'Bar Cubana, Brno' }),
    s('e3', 'zavreno', 'Kancelář zavřená — svátky', `${y}-12-23`, { endDate: `${y + 1}-01-01` }),
  ]
}

export function loadCompanyEvents(): CompanyEvent[] {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw === null) { const s = seed(); localStorage.setItem(KEY, JSON.stringify(s)); return s }
    return JSON.parse(raw) as CompanyEvent[]
  } catch { return [] }
}

function save(list: CompanyEvent[]) {
  try { localStorage.setItem(KEY, JSON.stringify(list)) } catch { /* noop */ }
  window.dispatchEvent(new Event(COMPANY_EVENTS_CHANGED))
}

export function loadSharedCalendar(): SharedCalendar {
  try { return { ...SHARED_CALENDAR_DEFAULT, ...JSON.parse(localStorage.getItem(CAL_KEY) ?? '{}') } } catch { return SHARED_CALENDAR_DEFAULT }
}
export function saveSharedCalendar(c: SharedCalendar) {
  try { localStorage.setItem(CAL_KEY, JSON.stringify(c)) } catch { /* noop */ }
  window.dispatchEvent(new Event(COMPANY_EVENTS_CHANGED))
}

/** Simulace zápisu do Google Kalendáře — v ostré verzi volání API na serveru. */
function pushToGoogle(id: string) {
  setTimeout(() => {
    const list = loadCompanyEvents()
    const e = list.find(x => x.id === id)
    if (!e) return
    e.sync = { status: 'synced', googleEventId: e.sync.googleEventId ?? `g${Math.random().toString(36).slice(2, 12)}`, syncedAt: new Date().toISOString() }
    save(list)
  }, 900)
}

export function saveCompanyEvent(e: Omit<CompanyEvent, 'id' | 'sync'> & { id?: string }) {
  const list = loadCompanyEvents()
  const prev = e.id ? list.find(x => x.id === e.id) : undefined
  const item: CompanyEvent = { ...e, id: e.id ?? `ev${Date.now()}`, sync: { status: 'pending', googleEventId: prev?.sync.googleEventId } }
  save(prev ? list.map(x => (x.id === item.id ? item : x)) : [...list, item])
  pushToGoogle(item.id)
  return item
}

/** Smaže akci z portálu i ze sdíleného kalendáře. */
export function removeCompanyEvent(id: string) {
  save(loadCompanyEvents().filter(x => x.id !== id))
}

/** Nejbližší výskyt (u ročních akcí letos / příští rok); null když už proběhla. */
export function nextOccurrence(e: CompanyEvent, today = new Date()): string | null {
  const t = new Date(today); t.setHours(0, 0, 0, 0)
  const last = new Date(e.endDate ?? e.date); last.setHours(0, 0, 0, 0)
  if (!e.yearly) return last >= t ? e.date : null
  const [, m, d] = e.date.split('-').map(Number)
  let n = new Date(t.getFullYear(), m - 1, d)
  if (n < t) n = new Date(t.getFullYear() + 1, m - 1, d)
  return iso(n)
}

/** Nadcházející akce seřazené podle data (s datem nejbližšího výskytu). */
export function upcomingEvents(list: CompanyEvent[], today = new Date()) {
  return list
    .map(e => ({ ...e, on: nextOccurrence(e, today) }))
    .filter((e): e is CompanyEvent & { on: string } => e.on !== null)
    .sort((a, b) => a.on.localeCompare(b.on))
}

export function useCompanyEvents() {
  const [list, setList] = useState<CompanyEvent[]>([])
  const [cal, setCal] = useState<SharedCalendar>(SHARED_CALENDAR_DEFAULT)
  useEffect(() => {
    const refresh = () => { setList(loadCompanyEvents()); setCal(loadSharedCalendar()) }
    refresh()
    window.addEventListener(COMPANY_EVENTS_CHANGED, refresh)
    window.addEventListener('storage', refresh)
    return () => { window.removeEventListener(COMPANY_EVENTS_CHANGED, refresh); window.removeEventListener('storage', refresh) }
  }, [])
  return { list, cal }
}
