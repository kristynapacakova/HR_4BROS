'use client'

import { useEffect, useState } from 'react'

/**
 * Aktivní / neaktivní uživatel. Když člověk skončí, HR ho deaktivuje (nemaže):
 * zůstanou mu smlouvy, dokumenty, výplaty i historie. Když se vrátí, HR ho znovu aktivuje
 * a přidá se nové období spolupráce — není potřeba zakládat nový účet.
 *
 * Neaktivní: nepřihlásí se, nezobrazuje se v Týmu, na Dashboardu (narozeniny, výročí),
 * v přehledech plnění, smluv a směrnic, nedostává notifikace ani úkoly.
 * Demo: localStorage. Ostrá verze: User.status + tabulka období spolupráce (viz docs/predani/02).
 */
export interface EmploymentPeriod {
  start: string // YYYY-MM-DD
  end: string | null // null = trvá
  endReason?: string
}
export interface UserStatus {
  active: boolean
  periods: EmploymentPeriod[]
}

const KEY = 'fb-user-status'
export const USER_STATUS_CHANGED_EVENT = 'fb-user-status-changed'

export function loadUserStatuses(): Record<string, UserStatus> {
  try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') } catch { return {} }
}
function write(map: Record<string, UserStatus>) {
  try { localStorage.setItem(KEY, JSON.stringify(map)) } catch { /* noop */ }
  window.dispatchEvent(new Event(USER_STATUS_CHANGED_EVENT))
}
const iso = (d: Date) => d.toISOString().slice(0, 10)

/** Je člověk k danému dni aktivní? Aktivní je i v poslední den spolupráce, od dalšího dne už ne. */
export function activeOn(st: UserStatus, day = iso(new Date())): boolean {
  const last = st.periods[st.periods.length - 1]
  if (!last) return st.active
  if (last.start > day) return false // návrat naplánovaný do budoucna
  return !last.end || last.end >= day
}

/** Výchozí stav = aktivní od data nástupu. `active` se vždy dopočítá z dat (deaktivace k datu se projeví sama). */
export function statusOf(map: Record<string, UserStatus>, id: string, startDate: Date): UserStatus {
  const st = map[id] ?? { active: true, periods: [{ start: iso(startDate), end: null }] }
  return { ...st, active: activeOn(st) }
}

/** Naplánovaný konec (poslední den) — jen pokud je v budoucnu. */
export function scheduledEnd(st: UserStatus, day = iso(new Date())): string | null {
  const last = st.periods[st.periods.length - 1]
  return last?.end && last.end >= day ? last.end : null
}

export function deactivateUser(id: string, startDate: Date, end: string, endReason: string) {
  const map = loadUserStatuses()
  const st = statusOf(map, id, startDate)
  const periods = st.periods.map((p, i) => (i === st.periods.length - 1 && !p.end ? { ...p, end, endReason } : p))
  write({ ...map, [id]: { active: end >= iso(new Date()), periods } })
}

export function reactivateUser(id: string, startDate: Date, start: string) {
  const map = loadUserStatuses()
  const st = statusOf(map, id, startDate)
  write({ ...map, [id]: { active: start <= iso(new Date()), periods: [...st.periods, { start, end: null }] } })
}

export function useUserStatuses() {
  const [map, setMap] = useState<Record<string, UserStatus>>({})
  useEffect(() => {
    const refresh = () => setMap(loadUserStatuses())
    refresh()
    window.addEventListener(USER_STATUS_CHANGED_EVENT, refresh)
    window.addEventListener('storage', refresh)
    return () => {
      window.removeEventListener(USER_STATUS_CHANGED_EVENT, refresh)
      window.removeEventListener('storage', refresh)
    }
  }, [])
  return map
}

/** Funkce, která řekne, jestli je uživatel dnes aktivní — pro filtrování seznamů lidí (všude stejné pravidlo). */
export function useIsActive() {
  const map = useUserStatuses()
  return (id: string) => (map[id] ? activeOn(map[id]) : true)
}
/** Naplánovaný návrat (aktivace od data v budoucnu) — datum, nebo null. */
export function scheduledStart(st: UserStatus, day = iso(new Date())): string | null {
  const last = st.periods[st.periods.length - 1]
  return last && last.start > day ? last.start : null
}
/** Zrušit naplánovaný návrat (ještě nenastoupil). */
export function cancelReactivation(id: string, startDate: Date) {
  const map = loadUserStatuses()
  const st = statusOf(map, id, startDate)
  if (!scheduledStart(st)) return
  write({ ...map, [id]: { active: false, periods: st.periods.slice(0, -1) } })
}
/** Zrušit naplánovanou deaktivaci (ještě neskončil). */
export function cancelDeactivation(id: string, startDate: Date) {
  const map = loadUserStatuses()
  const st = statusOf(map, id, startDate)
  const periods = st.periods.map((p, i) => (i === st.periods.length - 1 ? { start: p.start, end: null } : p))
  write({ ...map, [id]: { active: true, periods } })
}

/** Byl člověk aktivní aspoň jeden den v daném měsíci? (odměny, faktury a pásky za poslední měsíc ještě patří) */
export function activeInMonth(st: UserStatus | undefined, year: number, month: number): boolean {
  if (!st) return true
  const from = `${year}-${String(month).padStart(2, '0')}-01`
  const to = `${year}-${String(month).padStart(2, '0')}-31`
  return st.periods.some(p => p.start <= to && (!p.end || p.end >= from))
}
export function useActiveInMonth() {
  const map = useUserStatuses()
  return (id: string, year: number, month: number) => activeInMonth(map[id], year, month)
}
