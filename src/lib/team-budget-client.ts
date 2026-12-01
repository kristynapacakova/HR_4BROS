'use client'

import { useEffect, useState } from 'react'
import { DEMO_ADMIN, DEMO_TEAM, DEMO_TEAM_ADJUSTMENTS, type TeamAdjustmentRequest } from './mock-data'
import { loadTeamAdjustments, saveTeamAdjustments, TEAM_ADJUSTMENT_CHANGED_EVENT } from './team-adjustment-client'
import { loadTeamLeadOverrides, TEAM_LEAD_CHANGED_EVENT } from './team-lead-client'
import { pushNotification } from './notifications-client'

/**
 * Roční budget týmu na bonusy. Budget = částka na člověka (výchozí 5 000 Kč, HR ji může pro rok změnit)
 * × počet aktivních lidí v týmu team leadera. TL z něj přiděluje bonusy členům týmu;
 * každý bonus schvaluje HR a po schválení se přičte k odměně za zvolený měsíc.
 *
 * Bonus = TeamAdjustmentRequest se `budgetYear`. Čerpá se schválenými i čekajícími (aby TL nepřečerpal).
 * Demo: localStorage `fb-team-budget` (částka na člověka po letech) + `fb-team-adjustments`.
 */

export const DEFAULT_BUDGET_PER_PERSON = 5000
const KEY = 'fb-team-budget'
export const TEAM_BUDGET_CHANGED = 'fb-team-budget-changed'

function loadSettings(): Record<string, number> {
  try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') } catch { return {} }
}
export function setBudgetPerPerson(year: number, amount: number) {
  const s = loadSettings()
  s[year] = amount
  try { localStorage.setItem(KEY, JSON.stringify(s)) } catch { /* noop */ }
  window.dispatchEvent(new Event(TEAM_BUDGET_CHANGED))
}

export function proposeBonus(p: { teamLeadId: string; teamLeadName: string; teamLeadEmail: string; employeeId: string; employeeName: string; amount: number; title: string; month: number; year: number; budgetYear: number }) {
  const list = loadTeamAdjustments(DEMO_TEAM_ADJUSTMENTS)
  const req: TeamAdjustmentRequest = { ...p, id: `bonus-${Date.now()}`, sign: 'PLUS', status: 'PENDING', requestedAt: new Date().toISOString().slice(0, 10) }
  saveTeamAdjustments([req, ...list])
  pushNotification({ recipientEmail: DEMO_ADMIN.email, title: 'Bonus z budgetu týmu čeká na schválení', body: `${p.teamLeadName} → ${p.employeeName}: +${p.amount.toLocaleString('cs-CZ')} Kč (${p.title})`, href: '/admin/odmeny?sub=budgety' })
}

export function decideBonus(id: string, status: 'APPROVED' | 'REJECTED') {
  const list = loadTeamAdjustments(DEMO_TEAM_ADJUSTMENTS)
  const req = list.find(a => a.id === id)
  saveTeamAdjustments(list.map(a => (a.id === id ? { ...a, status } : a)))
  if (req) pushNotification({ recipientEmail: req.teamLeadEmail, title: status === 'APPROVED' ? 'Bonus schválen' : 'Bonus zamítnut', body: `${req.employeeName} — +${req.amount.toLocaleString('cs-CZ')} Kč (${req.title})`, href: '/admin/tym-fakturace' })
}

export function withdrawBonus(id: string) {
  saveTeamAdjustments(loadTeamAdjustments(DEMO_TEAM_ADJUSTMENTS).filter(a => !(a.id === id && a.status === 'PENDING')))
}

/** Živá data budgetů: nastavení, bonusy, přiřazení do týmů. */
export function useTeamBudgets(isActive: (id: string) => boolean) {
  const [settings, setSettings] = useState<Record<string, number>>({})
  const [adjustments, setAdjustments] = useState<TeamAdjustmentRequest[]>([])
  const [leads, setLeads] = useState<Record<string, string | null>>({})
  useEffect(() => {
    const refresh = () => { setSettings(loadSettings()); setAdjustments(loadTeamAdjustments(DEMO_TEAM_ADJUSTMENTS)); setLeads(loadTeamLeadOverrides()) }
    refresh()
    const evs = [TEAM_BUDGET_CHANGED, TEAM_ADJUSTMENT_CHANGED_EVENT, TEAM_LEAD_CHANGED_EVENT, 'storage']
    evs.forEach(e => window.addEventListener(e, refresh))
    return () => evs.forEach(e => window.removeEventListener(e, refresh))
  }, [])
  const perPerson = (year: number) => settings[year] ?? DEFAULT_BUDGET_PER_PERSON
  const teamOf = (tlId: string) => DEMO_TEAM.filter(m => m.id !== tlId && (m.id in leads ? leads[m.id] : m.teamLeadId) === tlId && isActive(m.id))
  const bonuses = (tlId: string, year: number) => adjustments.filter(a => a.budgetYear === year && a.teamLeadId === tlId && a.status !== 'REJECTED')
  const summary = (tlId: string, year: number) => {
    const team = teamOf(tlId)
    const b = bonuses(tlId, year)
    const total = perPerson(year) * team.length
    const approved = b.filter(a => a.status === 'APPROVED').reduce((s, a) => s + a.amount, 0)
    const pending = b.filter(a => a.status === 'PENDING').reduce((s, a) => s + a.amount, 0)
    return { team, total, approved, pending, left: total - approved - pending, bonuses: b }
  }
  const teamLeads = DEMO_TEAM.filter(m => m.role === 'TL')
  const allBonuses = (year: number) => adjustments.filter(a => a.budgetYear === year)
  return { perPerson, teamOf, summary, teamLeads, allBonuses }
}
