'use client'

import { useEffect, useState } from 'react'

/**
 * Pravidla výpočtu náhrady při nemoci — po rocích, nastavuje HR (Přehled odměn → Doklady a srážky).
 * Stejné pro zaměstnance i OSVČ (u OSVČ jde o firemní pravidlo podle stejné logiky).
 * Používá je kalkulačka HR u neschopenky / srážky za nemoc i kalkulačka v Pravidlech.
 *
 * Výpočet: srážka = běžná odměna za pracovní dny nemoci, které hradí firma − náhrada.
 * Náhrada = hodinovka snížená podle redukčních hranic × procento náhrady × hodiny za den × dny.
 * Dny nad limit firmy (od 15. dne) platí ČSSZ — firma je nehradí ani nestrhává.
 */
export interface SickRules {
  /** redukční hranice hodinového průměru (Kč/h) a kolik % z pásma se započítá */
  bands: { limit: number; rate: number }[]
  /** náhrada = tento podíl z redukovaného průměru (0,6 = 60 %) */
  compensationRate: number
  /** kolik prvních dní nemoci hradí firma */
  employerDays: number
}

/** 2026 — https://www.vypocet.cz/popis-vypoctu-nemocenske */
export const SICK_RULES_DEFAULT: SickRules = {
  bands: [{ limit: 294.85, rate: 0.9 }, { limit: 442.05, rate: 0.6 }, { limit: 884.05, rate: 0.3 }],
  compensationRate: 0.6,
  employerDays: 14,
}

const KEY = 'fb-sick-rules'
export const SICK_RULES_CHANGED = 'fb-sick-rules-changed'

function loadAll(): Record<string, SickRules> {
  try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') } catch { return {} }
}
/** Pravidla pro rok — když pro rok nejsou, vezme se nejbližší starší, jinak výchozí. */
export function sickRulesFor(year: number, all: Record<string, SickRules> = typeof window !== 'undefined' ? loadAll() : {}): SickRules {
  const ys = Object.keys(all).map(Number).filter(y => y <= year).sort((a, b) => b - a)
  return ys.length ? all[ys[0]] : SICK_RULES_DEFAULT
}
export function saveSickRules(year: number, r: SickRules) {
  const all = loadAll()
  all[year] = r
  try { localStorage.setItem(KEY, JSON.stringify(all)) } catch { /* noop */ }
  window.dispatchEvent(new Event(SICK_RULES_CHANGED))
}
export function useSickRules() {
  const [all, setAll] = useState<Record<string, SickRules>>({})
  useEffect(() => {
    const refresh = () => setAll(loadAll())
    refresh()
    window.addEventListener(SICK_RULES_CHANGED, refresh)
    window.addEventListener('storage', refresh)
    return () => { window.removeEventListener(SICK_RULES_CHANGED, refresh); window.removeEventListener('storage', refresh) }
  }, [])
  return { rulesFor: (y: number) => sickRulesFor(y, all), customYears: Object.keys(all).map(Number).sort() }
}

export function computeSick(hourly: number, hoursPerDay: number, days: number, r: SickRules) {
  let reduced = 0, prev = 0
  for (const b of r.bands) {
    if (hourly > prev) { reduced += (Math.min(hourly, b.limit) - prev) * b.rate; prev = b.limit }
  }
  const compensationHourly = reduced * r.compensationRate
  const normalTotal = hourly * hoursPerDay * days
  const compensationTotal = compensationHourly * hoursPerDay * days
  return { reduced, compensationHourly, normalTotal, compensationTotal, deduction: normalTotal - compensationTotal }
}

/** Velikonoční neděle (anonymní gregoriánský algoritmus) */
function easter(y: number) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25)
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451)
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1
  return new Date(y, month - 1, day)
}
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
function holidays(y: number): Set<string> {
  const fixed = ['01-01', '05-01', '05-08', '07-05', '07-06', '09-28', '10-28', '11-17', '12-24', '12-25', '12-26'].map(md => `${y}-${md}`)
  const e = easter(y)
  const fri = new Date(e); fri.setDate(e.getDate() - 2)
  const mon = new Date(e); mon.setDate(e.getDate() + 1)
  return new Set([...fixed, iso(fri), iso(mon)])
}
/** Pracovní dny, které hradí firma: v prvních `employerDays` kalendářních dnech neschopnosti (zbytek platí ČSSZ). */
export function paidWorkDays(from: string, to: string, employerDays: number): { paid: number; total: number } {
  if (!from || !to || to < from) return { paid: 0, total: 0 }
  const lim = new Date(from); lim.setDate(lim.getDate() + employerDays - 1)
  const capTo = iso(lim) < to ? iso(lim) : to
  return { paid: workDaysBetween(from, capTo), total: workDaysBetween(from, to) }
}

/** Pracovní dny (Po–Pá bez státních svátků ČR) mezi dvěma daty včetně. */
export function workDaysBetween(from: string, to: string): number {
  if (!from || !to || to < from) return 0
  let n = 0
  const end = new Date(to)
  for (const d = new Date(from); d <= end; d.setDate(d.getDate() + 1)) {
    const w = d.getDay()
    if (w !== 0 && w !== 6 && !holidays(d.getFullYear()).has(iso(d))) n++
  }
  return n
}
