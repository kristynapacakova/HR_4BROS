'use client'

import { useEffect, useState } from 'react'
import { DEMO_TEAM, SALARY_HISTORY, PERSONA_EMAIL_BY_ID, netOf, type PersonRecord } from './mock-data'
import { computeSickPayGeneric } from '@/app/profile/panels/SickPayCard'

/**
 * Odměna člověka — jediný zdroj pro výplaty, faktury OSVČ i přehledy. Nastavuje HR v Admin → Uživatelé.
 *
 * Každá změna platí „od měsíce“ (nástupní odměna = první záznam). U každého záznamu je měsíční částka
 * (mzda / paušál), úvazek v hodinách za měsíc a hodinovka. HR zadá buď částku (hodinovka se dopočítá),
 * nebo hodinovku (částka se dopočítá).
 *
 * Demo: localStorage `fb-pay-terms`; bez úprav se bere z údajů v mock-data (SALARY_HISTORY, monthlySalary,
 * hourlyRate × monthlyHours). Ostrá verze: tabulka PayTerm (personId, validFrom, monthly, hours, hourly,
 * entered, createdBy, createdAt) — změny jen přidávat, nemazat zpětně proplacené měsíce.
 */

export interface PayTerm {
  /** YYYY-MM — platí od tohoto měsíce */
  from: string
  /** měsíční mzda (hrubá) / paušál OSVČ */
  monthly: number
  /** úvazek — hodin za měsíc */
  hours: number
  /** Kč za hodinu */
  hourly: number
  /** co HR zadala — druhé se dopočítalo */
  entered: 'monthly' | 'hourly'
  note?: string
  setAt?: string
}

const KEY = 'fb-pay-terms'
export const PAY_TERMS_CHANGED = 'fb-pay-terms-changed'

const r100 = (n: number) => Math.round(n / 100) * 100
export const monthlyFromHourly = (hourly: number, hours: number) => r100(hourly * hours)
export const hourlyFromMonthly = (monthly: number, hours: number) => (hours > 0 ? Math.round(monthly / hours) : 0)
const ym = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`

/** přihlašovací (persona) id nebo id z týmu → id z týmu */
export function teamIdOf(id: string): string | undefined {
  if (DEMO_TEAM.some(m => m.id === id)) return id
  const email = PERSONA_EMAIL_BY_ID[id]
  return email ? DEMO_TEAM.find(m => m.email === email)?.id : undefined
}

/** Výchozí odměna z údajů (dokud ji HR nezmění). */
export function seedTerms(m: PersonRecord): PayTerm[] {
  const hours = m.monthlyHours ?? 160
  const start = ym(m.startDate)
  if (m.employmentType === 'ICO') {
    const hourly = m.hourlyRate ?? 0
    return [{ from: start, hourly, hours, monthly: monthlyFromHourly(hourly, hours), entered: 'hourly' }]
  }
  const hist = SALARY_HISTORY[m.id]
  if (hist) return hist.map((h, i) => ({ from: i === 0 && start < h.from ? start : h.from, monthly: h.gross, hours, hourly: hourlyFromMonthly(h.gross, hours), entered: 'monthly' as const }))
  const monthly = m.monthlySalary ?? 0
  return [{ from: start, monthly, hours, hourly: hourlyFromMonthly(monthly, hours), entered: 'monthly' }]
}

function loadAll(): Record<string, PayTerm[]> {
  try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') } catch { return {} }
}

export function termsOf(id: string, all: Record<string, PayTerm[]> = typeof window !== 'undefined' ? loadAll() : {}): PayTerm[] {
  const tid = teamIdOf(id)
  const m = DEMO_TEAM.find(x => x.id === tid)
  if (!m) return []
  return [...(all[m.id] ?? seedTerms(m))].sort((a, b) => a.from.localeCompare(b.from))
}

/** Odměna platná v daném měsíci (null = před nástupem). */
export function termAt(id: string, year: number, month: number, all?: Record<string, PayTerm[]>): PayTerm | null {
  const key = `${year}-${String(month).padStart(2, '0')}`
  const list = termsOf(id, all)
  return [...list].reverse().find(t => t.from <= key) ?? null
}

function write(id: string, list: PayTerm[]) {
  const all = loadAll()
  all[id] = [...list].sort((a, b) => a.from.localeCompare(b.from))
  try { localStorage.setItem(KEY, JSON.stringify(all)) } catch { /* noop */ }
  window.dispatchEvent(new Event(PAY_TERMS_CHANGED))
}

/** Uloží odměnu od daného měsíce (stejný měsíc přepíše). */
export function setPayTerm(id: string, term: PayTerm) {
  const tid = teamIdOf(id)
  if (!tid) return
  write(tid, [...termsOf(tid).filter(t => t.from !== term.from), { ...term, setAt: new Date().toISOString() }])
}

/** Smaže změnu (nástupní odměnu smazat nejde). */
export function removePayTerm(id: string, from: string) {
  const tid = teamIdOf(id)
  if (!tid) return
  const list = termsOf(tid)
  if (list.length <= 1 || list[0].from === from) return
  write(tid, list.filter(t => t.from !== from))
}

/** Datum poslední změny odměny, která už platí (YYYY-MM-01) — pro kontrolu mzdového výměru. */
export function lastPayChangeOf(id: string, now = new Date()): string | null {
  const key = ym(now)
  const list = termsOf(id).filter(t => t.from <= key)
  return list.length > 1 ? `${list[list.length - 1].from}-01` : null
}

/** Hook: přepočítá výplaty / faktury podle aktuální odměny. */
export function usePayTerms() {
  const [all, setAll] = useState<Record<string, PayTerm[]>>({})
  useEffect(() => {
    const refresh = () => setAll(loadAll())
    refresh()
    window.addEventListener(PAY_TERMS_CHANGED, refresh)
    window.addEventListener('storage', refresh)
    return () => { window.removeEventListener(PAY_TERMS_CHANGED, refresh); window.removeEventListener('storage', refresh) }
  }, [])
  const at = (id: string, year: number, month: number) => termAt(id, year, month, all)
  /** přepočet řádku výplaty (hrubá, čistá) */
  const amountsFor = (id: string, employmentType: string, year: number, month: number, fallback: { grossAmount: number; netAmount: number }) => {
    const t = at(id, year, month)
    if (!t) return fallback
    return { grossAmount: t.monthly, netAmount: netOf(employmentType, t.monthly) }
  }
  return { all, at, terms: (id: string) => termsOf(id, all), amountsFor }
}

/**
 * Srážka za nemoc z neschopenky podle Pravidel (stejný výpočet jako kalkulačka v Pravidlech):
 * za 1.–14. den se místo odměny platí náhrada (60 % redukovaného průměru), od 15. dne nemocenská ČSSZ.
 * Srážka = běžná odměna za ty dny − náhrada. Počítá se z odměny platné v měsíci začátku neschopnosti:
 * hodinovka (u OSVČ zadaná sazba, jinak mzda / úvazek) a délka dne podle úvazku (hodiny / 21,75) — pro HPP, DPP, DPČ i OSVČ.
 */
export function sickDeductionFor(id: string, from: string, to: string): { days: number; deduction: number; compensation: number } | null {
  if (!from || !to || to < from) return null
  const t = termAt(id, Number(from.slice(0, 4)), Number(from.slice(5, 7)))
  if (!t) return null
  const days = Math.round((new Date(to).getTime() - new Date(from).getTime()) / 86400000) + 1
  // stejně jako kalkulačka v Pravidlech: průměrná hodinovka z odměny (OSVČ jejich hodinovka), den = úvazek / 21,75
  const hoursPerDay = t.hours > 0 ? t.hours / 21.75 : 8
  const r = computeSickPayGeneric(t.hourly, hoursPerDay, days)
  return { days, deduction: Math.round(r.deduction), compensation: Math.round(r.compensationTotal) }
}
