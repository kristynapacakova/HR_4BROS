'use client'

import { useMemo, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { DEMO_TEAM } from '@/lib/mock-data'
import { Avatar, personView, plural, useProfiles } from '@/app/team/teamPeople'
import type { BozpState, ContractState, Issue } from '@/lib/hr/model'
import { useIsActive } from '@/lib/user-status-client'
import { useDocuments } from '@/lib/hr/documents-client'

export interface ComplianceRow {
  id: string
  contract: { state: ContractState; endsAt: string | null; daysLeft: number | null; template: string | null }
  directives: { required: number; acknowledged: number; missing: string[] }
  bozp: { state: BozpState; validUntil: string | null; daysLeft: number | null; required: boolean }
  issues: Issue[]
}

type Filter = 'all' | 'issues' | 'contracts' | 'directives' | 'bozp'

const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('cs-CZ') : '')
const days = (n: number) => `${n} ${plural(n, 'den', 'dny', 'dní')}`

/** Barevný stav buňky: hotovo (mint) · brzy (gold) · chybí (navy) */
function Chip({ tone, children, title }: { tone: 'ok' | 'soon' | 'bad' | 'muted'; children: ReactNode; title?: string }) {
  const cls = tone === 'ok' ? 'bg-mint text-navy' : tone === 'soon' ? 'bg-gold text-navy' : tone === 'bad' ? 'bg-navy text-white' : 'bg-alice text-navy/60'
  return <span title={title} className={`inline-block text-[11px] font-bold uppercase tracking-[0.04em] px-2 py-1 whitespace-nowrap ${cls}`}>{children}</span>
}


/** Smlouvy a povinné dokumenty (stejné jako Přehled smluv) + konec smlouvy na dobu určitou */
function DocsCell({ doc, c }: { doc: { state: string; missing: string[]; waiting: number } | null; c: ComplianceRow['contract'] }) {
  const end = c.state === 'ENDED' ? <Chip tone="bad">Skončila {fmt(c.endsAt)}</Chip>
    : c.state === 'ENDING' ? <Chip tone="soon" title={`Končí ${fmt(c.endsAt)}`}>Končí za {days(c.daysLeft!)}</Chip> : null
  if (doc?.state === 'missing') return <span className="flex flex-wrap gap-1"><Chip tone="bad" title={`Chybí: ${doc.missing.join(', ')}`}>Chybí: {doc.missing.length > 2 ? `${doc.missing.length} dokumenty` : doc.missing.join(', ')}</Chip>{end}</span>
  if (doc?.state === 'waiting') return <span className="flex flex-wrap gap-1"><Chip tone="soon">Čeká na podpis ({doc.waiting})</Chip>{end}</span>
  if (end) return end
  return c.endsAt ? <span className="text-[12px] text-navy/60">✓ do {fmt(c.endsAt)}</span> : <span className="text-[12px] text-navy/60">✓ v pořádku</span>
}

function BozpCell({ b }: { b: ComplianceRow['bozp'] }) {
  if (!b.required) return <span className="text-[12px] text-navy/40">netýká se (OSVČ)</span>
  switch (b.state) {
    case 'MISSING': return <Chip tone="bad">Neabsolvováno</Chip>
    case 'EXPIRED': return <Chip tone="bad">Propadlé {fmt(b.validUntil)}</Chip>
    case 'EXPIRING': return <Chip tone="soon" title={`Platí do ${fmt(b.validUntil)}`}>Vyprší za {days(b.daysLeft!)}</Chip>
    default: return <span className="text-[12px] text-navy/60">✓ do {fmt(b.validUntil)}</span>
  }
}

export function ComplianceClient({ rows: allRows, onShowContracts }: { rows: ComplianceRow[]; onShowContracts?: () => void }) {
  const profiles = useProfiles()
  const isActive = useIsActive()
  // neaktivní uživatelé nemají co plnit
  const rows = allRows.filter(r => isActive(r.id))
  const [filter, setFilter] = useState<Filter>('issues')
  const person = (id: string) => { const m = DEMO_TEAM.find(x => x.id === id)!; return personView(m, profiles[m.id]) }

  // smlouvy a dokumenty podle stejných pravidel jako Přehled smluv (src/lib/hr/documents.ts) + konec smlouvy
  const { stateOf: docStateOf } = useDocuments()
  const docOf = (id: string) => { const m = DEMO_TEAM.find(x => x.id === id); return m ? docStateOf(m) : null }
  const contractProblem = (r: ComplianceRow) => (docOf(r.id)?.state ?? 'ok') !== 'ok' || r.contract.state === 'ENDED' || r.contract.state === 'ENDING'
  const issueCount = (r: ComplianceRow) => r.issues.filter(i => !i.kind.startsWith('CONTRACT')).length + (contractProblem(r) ? 1 : 0)
  const is = {
    contracts: contractProblem,
    directives: (r: ComplianceRow) => r.directives.missing.length > 0,
    bozp: (r: ComplianceRow) => r.bozp.required && r.bozp.state !== 'OK',
  }
  const anyIssue = (r: ComplianceRow) => issueCount(r) > 0

  const counts = useMemo(() => ({
    contracts: rows.filter(is.contracts).length,
    directives: rows.filter(is.directives).length,
    bozp: rows.filter(is.bozp).length,
    issues: rows.filter(anyIssue).length,
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [rows, profiles])

  const visible = rows.filter(r =>
    filter === 'all' ? true : filter === 'issues' ? anyIssue(r) : is[filter](r),
  ).sort((a, b) => issueCount(b) - issueCount(a))

  const tiles: { k: Filter; label: string; n: number; hint: string }[] = [
    { k: 'contracts', label: 'Smlouvy', n: counts.contracts, hint: 'chybí, k podpisu nebo končí' },
    { k: 'directives', label: 'Směrnice', n: counts.directives, hint: 'někdo nepotvrdil' },
    { k: 'bozp', label: 'BOZP', n: counts.bozp, hint: 'chybí, propadlé, brzy' },
  ]

  return (
    <div className="space-y-5">
      {/* souhrn — kliknutím filtruje */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {tiles.map(t => (
          <button key={t.k} type="button" onClick={() => setFilter(f => (f === t.k ? 'issues' : t.k))}
            className={`text-left p-5 border transition-colors ${filter === t.k ? 'bg-navy text-white border-navy' : 'bg-white text-navy border-[rgba(13,33,79,0.14)] hover:border-navy'}`}>
            <p className={`kicker ${filter === t.k ? 'text-gold' : 'text-navy/55'}`}>{t.label}</p>
            <p className="font-headline text-[32px] leading-none mt-2" style={{ fontWeight: 600 }}>{t.n}</p>
            <p className={`text-xs mt-1 ${filter === t.k ? 'text-white/60' : 'text-navy/55'}`}>{plural(t.n, 'člověk', 'lidé', 'lidí')} · {t.hint}</p>
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-1 text-sm">
        {([['issues', `Nesplněno (${counts.issues})`], ['all', `Všichni (${rows.length})`]] as [Filter, string][]).map(([k, l]) => (
          <button key={k} type="button" onClick={() => setFilter(k)} className={`px-3 py-1.5 font-semibold border ${filter === k ? 'bg-navy text-white border-navy' : 'bg-white text-navy border-[rgba(13,33,79,0.14)] hover:border-navy'}`}>{l}</button>
        ))}
        {!['issues', 'all'].includes(filter) && <span className="ml-2 text-navy/55">Filtr: {tiles.find(t => t.k === filter)?.label} · <button className="underline" onClick={() => setFilter('issues')}>zrušit</button></span>}
      </div>

      <section className="bg-white border border-[rgba(13,33,79,0.14)] overflow-x-auto">
        <table className="w-full text-sm min-w-[760px]">
          <thead>
            <tr className="bg-navy text-white text-left">
              {['Člověk', 'Smlouva', 'Směrnice', 'BOZP'].map(h => <th key={h} className="px-4 py-3 kicker text-white/70 font-bold">{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {visible.length === 0 && (
              <tr><td colSpan={4} className="px-4 py-10 text-center text-navy/60">Všechno splněno ✓</td></tr>
            )}
            {visible.map(r => {
              const p = person(r.id)
              return (
                <tr key={r.id} className="border-t border-[rgba(13,33,79,0.08)] hover:bg-alice/40">
                  <td className="px-4 py-3">
                    <Link href={`/team/${r.id}`} className="flex items-center gap-3 group">
                      <Avatar p={p} size={36} fontSize={12} />
                      <span className="min-w-0">
                        <span className="block font-semibold text-navy group-hover:text-violet truncate">{p.name}</span>
                        <span className="block text-[11px] text-navy/55 truncate">{p.position} · {p.department}</span>
                      </span>
                    </Link>
                  </td>
                  <td className="px-4 py-3">
                    {onShowContracts
                      ? <button type="button" onClick={onShowContracts} title="Otevřít Přehled smluv" className="text-left hover:opacity-80"><DocsCell doc={docOf(r.id)} c={r.contract} /></button>
                      : <DocsCell doc={docOf(r.id)} c={r.contract} />}
                  </td>
                  <td className="px-4 py-3">
                    {r.directives.missing.length === 0
                      ? <span className="text-[12px] text-navy/60">✓ {r.directives.acknowledged}/{r.directives.required}</span>
                      : <Chip tone="bad" title={`Chybí: ${r.directives.missing.join(', ')}`}>{r.directives.acknowledged}/{r.directives.required} potvrzeno</Chip>}
                  </td>
                  <td className="px-4 py-3"><BozpCell b={r.bozp} /></td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </section>

      <p className="text-xs text-navy/50">
        Pravidla: BOZP mají jen HPP, DPP a DPČ (ne OSVČ), platí 12 měsíců a upozorňujeme 30 dní předem · konec smlouvy na dobu určitou hlídáme 90 dní předem · povinné směrnice musí potvrdit každý.
        Nastavují se v <code>src/lib/hr/model.ts</code>.
      </p>
    </div>
  )
}
