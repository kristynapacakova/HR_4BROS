'use client'

import { useEffect, useRef, useState } from 'react'
import { Upload, Eye, Download, Trash2, X, Search, Archive, ArchiveRestore, FileText } from 'lucide-react'
import type { ComplianceRow } from '@/app/admin/plneni/ComplianceClient'
import { DEMO_TEAM, TEAM_DEPARTMENTS, CONTRACT_TEMPLATES } from '@/lib/mock-data'
import { isFlowItem, flowIdOf, removeFlowContract, archiveFlowContract } from '@/lib/contract-flow-client'
import { useDocuments } from '@/lib/hr/documents-client'
import { DOC_KINDS, TYPE_SHORT, kindType, matchKind } from '@/lib/hr/documents'
import { useContractTemplates } from '@/lib/contract-template-client'
import { printFlowContract } from '@/lib/print-contract'
import { Avatar, PhotoFill, personView, tintOf, useProfiles, type PersonView } from '@/app/team/teamPeople'
import { departmentColor } from '@/lib/team-colors'
import { pushNotification } from '@/lib/notifications-client'
import { useIsActive } from '@/lib/user-status-client'
import {
  addStoredContract, updateStoredContract, removeStoredContract, archiveStoredContract,
  openStoredContract, downloadStoredContract, CONTRACT_DOC_TYPES, type StoredContract, type StoredContractStatus,
} from '@/lib/contract-file-client'

const fmtDate = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('cs-CZ') : '—')
const TYPE_BY_EMPLOYMENT: Record<string, string> = { HPP: 'HPP', DPP: 'DPP', DPC: 'DPČ', ICO: 'IČO' }

/* pravidla povinných dokumentů jsou společná pro celou aplikaci: src/lib/hr/documents.ts */
const daysTo = (d: Date) => Math.ceil((new Date(d).getTime() - Date.now()) / 86400000)
const plural = (n: number, one: string, few: string, many: string) => (n === 1 ? one : n >= 2 && n <= 4 ? few : many)

/** jedna věc k vyřízení u uživatele: chybí (nahrát / vystavit) nebo čeká (podpis, konec smlouvy, směrnice, BOZP) */
type Todo = { tone: 'miss' | 'wait'; text: string }

/**
 * Přehled smluv a plnění (jedna záložka).
 * Nahoře dvě čísla — kolik dokumentů chybí a kolik čeká na vyřízení; klik vyfiltruje karty níže.
 * Pod tím uživatelé po týmech jako na stránce Tým Four Bros; žluté číslo = kolik věcí je potřeba vyřešit,
 * bez značky = vše hotovo. Klik na uživatele otevře jeho složku se všemi dokumenty.
 */
export function ContractOverview({ compliance = [] }: { compliance?: ComplianceRow[] }) {
  const profiles = useProfiles()
  const { flow, docsOf, kindOf, ctxOf } = useDocuments()
  const templates = useContractTemplates(CONTRACT_TEMPLATES)
  const flowOf = (c: StoredContract) => flow.find(f => f.id === flowIdOf(c))
  const openDoc = (c: StoredContract) => { const f = isFlowItem(c) ? flowOf(c) : null; if (f) printFlowContract(f, templates); else openStoredContract(c) }
  const downloadDoc = (c: StoredContract) => { const f = isFlowItem(c) ? flowOf(c) : null; if (f) printFlowContract(f, templates); else downloadStoredContract(c) }
  const [showArchive, setShowArchive] = useState(false)
  const [hideOk, setHideOk] = useState(false)
  const archive = (c: StoredContract, on: boolean) => (isFlowItem(c) ? archiveFlowContract(flowIdOf(c), on) : archiveStoredContract(c.id, on))
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<'miss' | 'wait' | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)
  const [upload, setUpload] = useState<{ personId: string; type?: string; name?: string } | null>(null)
  // dokumenty jsou v prohlížeči — čísla a značky ukážeme až po načtení, ať neproblikne „vše chybí“
  const [ready, setReady] = useState(false)
  useEffect(() => setReady(true), [])

  const isActive = useIsActive()
  // neaktivní uživatelé (Admin → Uživatelé) se v přehledu neukazují; jejich smlouvy zůstávají uložené
  const TEAM = DEMO_TEAM.filter(m => isActive(m.id))
  type M = typeof DEMO_TEAM[number]
  const person = (m: M) => personView(m, profiles[m.id])
  const comp = (id: string) => compliance.find(r => r.id === id)

  /** co je u uživatele potřeba vyřešit */
  const todosOf = (m: M): Todo[] => {
    const out: Todo[] = []
    DOC_KINDS.forEach(k => {
      const st = kindOf(m, k)
      if (st === 'missing') out.push({ tone: 'miss', text: `${k.name(m.employmentType)} — chybí` })
      if (st === 'outdated') out.push({ tone: 'miss', text: `Nový mzdový výměr — mzda se změnila od ${fmtDate(ctxOf(m).lastSalaryChange)}` })
    })
    docsOf(m.id, false).filter(c => c.status !== 'SIGNED').forEach(c => out.push({ tone: 'wait', text: `${c.name} — čeká na podpis` }))
    if (m.contractTermType === 'URCITA' && m.contractEndDate) {
      const d = daysTo(m.contractEndDate)
      if (d <= 90) out.push({ tone: 'wait', text: d < 0 ? `Smlouva skončila ${fmtDate(m.contractEndDate.toISOString())}` : `Smlouva končí za ${d} ${plural(d, 'den', 'dny', 'dní')}` })
    }
    const r = comp(m.id)
    if (r) {
      r.directives.missing.forEach(d => out.push({ tone: 'wait', text: `Nepotvrzená směrnice: ${d}` }))
      if (r.bozp.required) {
        if (r.bozp.state === 'MISSING') out.push({ tone: 'miss', text: 'Školení BOZP — chybí' })
        if (r.bozp.state === 'EXPIRED') out.push({ tone: 'miss', text: 'Školení BOZP — propadlé' })
        if (r.bozp.state === 'EXPIRING') out.push({ tone: 'wait', text: `Školení BOZP vyprší za ${r.bozp.daysLeft} dní` })
      }
    }
    return out
  }
  const todos = new Map(TEAM.map(m => [m.id, todosOf(m)]))
  const all = Array.from(todos.values()).flat()
  const nMiss = all.filter(t => t.tone === 'miss').length
  const nWait = all.filter(t => t.tone === 'wait').length

  const q = query.trim().toLowerCase()
  const people = TEAM
    .filter(m => !q || m.name.toLowerCase().includes(q))
    .filter(m => { const t = todos.get(m.id)!; return filter ? t.some(x => x.tone === filter) : !hideOk || t.length > 0 })
    .sort((a, b) => a.name.localeCompare(b.name, 'cs'))

  const tile = (k: 'miss' | 'wait', n: number, label: string, sub: string) => {
    const on = filter === k
    return (
      <button type="button" onClick={() => setFilter(f => (f === k ? null : k))}
        className={`text-left px-5 py-4 flex items-center gap-4 transition-colors ${k === 'miss' ? 'bg-navy text-white hover:bg-[#1a2f63]' : 'bg-gold text-navy hover:bg-[#e6d800]'} ${on ? 'outline outline-4 outline-violet -outline-offset-4' : ''}`}>
        <span className="font-headline text-[40px] leading-none" style={{ fontWeight: 600 }}>{ready ? n : '–'}</span>
        <span>
          <span className="block font-semibold text-[16px]">{plural(n, 'dokument', 'dokumenty', 'dokumentů')} {label}</span>
          <span className="block text-[12px] opacity-70">{on ? 'zobrazeno níže · klikem zrušíš' : sub}</span>
        </span>
      </button>
    )
  }

  const open = openId ? TEAM.find(m => m.id === openId) ?? DEMO_TEAM.find(m => m.id === openId) : null

  return (
    <div className="space-y-4">
      <div className="grid sm:grid-cols-2 gap-3">
        {tile('miss', nMiss, 'chybí', 'klikni a níže uvidíš jen uživatele, kterých se to týká')}
        {tile('wait', nWait, 'čeká na vyřízení', 'podpis, končící smlouva, směrnice, BOZP')}
      </div>

      <div className="bg-white border border-[rgba(13,33,79,0.14)] flex flex-wrap items-center gap-x-5 gap-y-3 px-4 py-3">
        <label className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-navy/40 absolute left-3 top-1/2 -translate-y-1/2" />
          <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Hledat uživatele" className="w-full border border-[rgba(13,33,79,0.25)] bg-white pl-9 pr-3 py-2 text-sm text-navy focus:outline-none focus:border-violet" />
        </label>
        <label className="inline-flex items-center gap-2 text-sm text-navy cursor-pointer">
          <input type="checkbox" checked={hideOk} onChange={e => setHideOk(e.target.checked)} className="w-4 h-4 accent-violet" />
          Skrýt uživatele, kteří mají vše v pořádku
        </label>
        <label className="inline-flex items-center gap-2 text-sm text-navy cursor-pointer">
          <input type="checkbox" checked={showArchive} onChange={e => setShowArchive(e.target.checked)} className="w-4 h-4 accent-violet" />
          Zobrazit archiv
        </label>
        <button type="button" onClick={() => setUpload({ personId: '' })} className="ml-auto inline-flex items-center gap-2 bg-navy text-white px-5 py-2.5 text-sm font-semibold hover:bg-violet"><Upload className="w-4 h-4" />Nahrát smlouvu</button>
      </div>

      {people.length === 0
        ? <p className="bg-white border border-[rgba(13,33,79,0.14)] px-5 py-6 text-sm text-navy/50 text-center">{q ? 'Nikdo neodpovídá hledání.' : 'Všechno vyřízeno.'}</p>
        : (
          <div className="bg-white border border-[rgba(13,33,79,0.14)] px-6 lg:px-10 pt-2 pb-4">
            {TEAM_DEPARTMENTS.map(dept => people.filter(m => m.department === dept)).filter(l => l.length).map((members, i) => {
              const dept = members[0].department
              const color = departmentColor(dept).toUpperCase() === '#FFFFFF' ? '#0d214f' : departmentColor(dept)
              return (
                <section key={dept} className={`grid lg:grid-cols-[170px_1fr] gap-5 pt-6 pb-6 ${i ? 'border-t border-[rgba(13,33,79,0.14)]' : ''}`}>
                  <div>
                    <span className="block w-4 h-4 mb-3" style={{ background: color }} aria-hidden="true" />
                    <h2 className="font-headline text-navy text-[26px] leading-none" style={{ fontWeight: 600 }}>{dept}</h2>
                    <p className="text-sm text-navy/55 mt-2">{members.length} {plural(members.length, 'člověk', 'lidé', 'lidí')}</p>
                  </div>
                  <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-x-4 gap-y-6">
                    {members.map(m => {
                      const p = person(m)
                      const n = todos.get(m.id)!.length
                      return (
                        <button key={m.id} type="button" onClick={() => setOpenId(m.id)} className="group flex flex-col justify-start self-start min-w-0 text-left">
                          <div className="relative w-full aspect-[3/4] overflow-hidden group-hover:outline group-hover:outline-2 group-hover:outline-navy" style={{ background: tintOf(p.color, 0.22) }}>
                            <PhotoFill p={p} />
                            {ready && n > 0 && <span title={`${n} k vyřízení (chybí nebo čeká)`} className="absolute top-1.5 right-1.5 min-w-[22px] text-center px-1.5 py-0.5 bg-gold text-navy text-[12px] font-bold">{n}</span>}
                          </div>
                          <p className="mt-2 text-center text-[13px] font-semibold text-navy leading-tight group-hover:text-violet transition-colors">{m.name}</p>
                          <p className="mt-1 text-center text-[9px] font-semibold uppercase tracking-[0.08em] text-navy/55 leading-tight">{m.position}</p>
                        </button>
                      )
                    })}
                  </div>
                </section>
              )
            })}
          </div>
        )}

      <p className="text-[11px] text-navy/50">
        <span className="font-bold bg-gold text-navy px-1.5">2</span> = kolik dokumentů je u uživatele potřeba vyřešit (chybí nebo čeká), bez značky = vše hotovo.
        Klik na uživatele otevře jeho složku. Povinné dokumenty podle typu spolupráce; BOZP jen HPP, DPP, DPČ (platí 12 měsíců).
      </p>

      {open && (
        <PersonFolder m={open} p={person(open)} todos={todos.get(open.id) ?? todosOf(open)} docs={docsOf(open.id, showArchive)} compRow={comp(open.id)}
          kindOf={k => kindOf(open, k)}
          onClose={() => setOpenId(null)} onUpload={(type, name) => setUpload({ personId: open.id, type, name })}
          onOpen={openDoc} onDownload={downloadDoc} onArchive={archive} />
      )}
      {upload && <UploadModal key={JSON.stringify(upload)} people={[...DEMO_TEAM].sort((a, b) => a.name.localeCompare(b.name, 'cs'))} presetPerson={upload.personId} presetType={upload.type} presetName={upload.name} onClose={() => setUpload(null)} />}
    </div>
  )
}

/** Složka uživatele: dokumenty rozdělené po druzích, dodatky pod hlavní smlouvou, nejnovější nahoře. */
function PersonFolder({ m, p, todos, docs, compRow, kindOf, onClose, onUpload, onOpen, onDownload, onArchive }: {
  m: typeof DEMO_TEAM[number]; p: PersonView; todos: Todo[]; docs: StoredContract[]; compRow?: ComplianceRow
  kindOf: (k: typeof DOC_KINDS[number]) => string
  onClose: () => void; onUpload: (type?: string, name?: string) => void
  onOpen: (c: StoredContract) => void; onDownload: (c: StoredContract) => void; onArchive: (c: StoredContract, on: boolean) => void
}) {
  const newest = (a: StoredContract, b: StoredContract) => (b.signedAt ?? b.uploadedAt).localeCompare(a.signedAt ?? a.uploadedAt)
  const used = new Set<string>()
  const sections = DOC_KINDS.map(k => {
    const st = kindOf(k)
    const items = docs.filter(matchKind(k)).sort(newest)
    // dodatky patří pod hlavní smlouvu
    const extra = k.key === 'main' ? docs.filter(c => c.type === 'Dodatek').sort(newest) : []
    ;[...items, ...extra].forEach(c => used.add(c.id))
    return { k, st, items, extra }
  }).filter(s => s.st !== 'na' || s.items.length)
  const other = docs.filter(c => !used.has(c.id)).sort(newest)

  const Row = ({ c, sub }: { c: StoredContract; sub?: boolean }) => (
    <li className={`flex flex-wrap items-center gap-x-3 gap-y-1 py-2 ${sub ? 'pl-6' : ''} ${c.archivedAt ? 'opacity-60' : ''}`}>
      <span className="text-navy/35 w-4 text-center">{sub ? '↳' : <FileText className="w-4 h-4" />}</span>
      <span className="flex-1 min-w-[180px]">
        <span className="block text-[14px] font-semibold text-navy">{c.name}</span>
        <span className="block text-[12px] text-navy/50">{c.signedAt ? `podepsáno ${fmtDate(c.signedAt)}` : `nahráno ${fmtDate(c.uploadedAt)}`}{c.archivedAt ? ` · archivováno ${fmtDate(c.archivedAt)}` : ''}</span>
      </span>
      {c.status !== 'SIGNED' && (isFlowItem(c)
        ? <span className="text-[10px] font-bold uppercase tracking-[0.06em] bg-gold text-navy px-1.5 py-0.5">{c.notes || 'Čeká na podpis'}</span>
        : <button type="button" onClick={() => updateStoredContract(c.id, { status: 'SIGNED', signedAt: new Date().toISOString().slice(0, 10) })} title="Označit jako podepsanou" className="text-[10px] font-bold uppercase tracking-[0.06em] bg-gold text-navy px-1.5 py-0.5 hover:bg-navy hover:text-white">Čeká na podpis · označit podepsanou</button>)}
      <button type="button" onClick={() => onOpen(c)} className="p-1 text-navy/50 hover:text-navy" title="Otevřít"><Eye className="w-4 h-4" /></button>
      <button type="button" onClick={() => onDownload(c)} className="p-1 text-navy/50 hover:text-navy" title="Stáhnout"><Download className="w-4 h-4" /></button>
      <button type="button" onClick={() => onArchive(c, !c.archivedAt)} className="p-1 text-navy/45 hover:text-navy" title={c.archivedAt ? 'Vrátit z archivu' : 'Archivovat (skryje se, nezapočítává se, jde dohledat)'}>{c.archivedAt ? <ArchiveRestore className="w-4 h-4" /> : <Archive className="w-4 h-4" />}</button>
      <button type="button" onClick={() => {
        if (!confirm(`Smazat „${c.name}“ u uživatele ${m.name}?\n\nZmizí i z jeho Dokumentů. Nejde to vrátit.`)) return
        if (isFlowItem(c)) removeFlowContract(flowIdOf(c)); else removeStoredContract(c.id)
      }} className="p-1 text-navy/35 hover:text-navy" title="Smazat (jen HR)"><Trash2 className="w-4 h-4" /></button>
    </li>
  )
  const Missing = ({ text, type, name }: { text: string; type?: string; name?: string }) => (
    <li className="flex items-center gap-3 py-2">
      <span className="text-navy/35 w-4 text-center">–</span>
      <span className="flex-1 text-[14px] text-navy/60">{text}</span>
      <button type="button" onClick={() => onUpload(type, name)} className="text-xs font-semibold bg-navy text-white px-3 py-1.5 hover:bg-violet">Nahrát</button>
    </li>
  )
  const Section = ({ title, count, children }: { title: string; count?: number; children: React.ReactNode }) => (
    <section className="py-3 border-b border-[rgba(13,33,79,0.07)] last:border-0">
      <p className="flex items-center gap-2 mb-1"><span className="font-headline text-[16px] text-navy" style={{ fontWeight: 600 }}>{title}</span>{count ? <span className="text-[12px] text-navy/45">{count}</span> : null}</p>
      <ul>{children}</ul>
    </section>
  )
  const d = compRow?.directives
  const b = compRow?.bozp

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-navy/40" onClick={onClose}>
      <aside onClick={e => e.stopPropagation()} className="bg-white w-full max-w-xl h-full overflow-y-auto shadow-[-12px_0_40px_rgba(13,33,79,0.18)]">
        <div className="flex items-center gap-4 px-6 py-5 border-b border-[rgba(13,33,79,0.08)] sticky top-0 bg-white z-10">
          <Avatar p={p} size={52} fontSize={16} />
          <div className="flex-1 min-w-0">
            <p className="kicker text-navy/45">Složka</p>
            <p className="font-headline text-xl text-navy" style={{ fontWeight: 600 }}>{m.name}</p>
            <p className="text-sm text-navy/60">{TYPE_SHORT[m.employmentType] ?? m.employmentType} · {m.position} · {m.department}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Zavřít" className="text-navy/50 hover:text-navy"><X className="w-6 h-6" /></button>
        </div>
        {todos.length > 0 && (
          <div className="px-6 py-3 bg-alice/60">
            <p className="kicker text-navy/55 mb-1">Potřeba vyřešit</p>
            {todos.map((t, i) => <p key={i} className="text-[14px] text-navy">• {t.text}</p>)}
          </div>
        )}
        <div className="px-6 py-2">
          {sections.map(({ k, st, items, extra }) => (
            <Section key={k.key} title={k.key === 'main' ? k.name(m.employmentType) : k.key === 'wage' ? 'Mzdové výměry' : k.key === 'handover' ? 'Předávací protokoly' : k.name(m.employmentType)} count={items.length + extra.length}>
              {st === 'outdated' && <Missing text="Nový mzdový výměr — mzda se změnila" type={kindType(k, m.employmentType)} name={k.name(m.employmentType)} />}
              {st === 'missing' && <Missing text={`${k.name(m.employmentType)} — chybí`} type={kindType(k, m.employmentType)} name={k.name(m.employmentType)} />}
              {items.map(c => <Row key={c.id} c={c} />)}
              {extra.map(c => <Row key={c.id} c={c} sub />)}
            </Section>
          ))}
          {other.length > 0 && <Section title="Ostatní dokumenty" count={other.length}>{other.map(c => <Row key={c.id} c={c} />)}</Section>}
          {d && d.required > 0 && (
            <Section title="Směrnice — potvrzení">
              <li className="py-2 text-[14px] text-navy">Potvrzeno {d.acknowledged} z {d.required}</li>
              {d.missing.map(x => <li key={x} className="flex items-center gap-3 py-1.5 text-[14px] text-navy/60"><span className="text-navy/35 w-4 text-center">–</span>{x} — nepotvrzeno</li>)}
            </Section>
          )}
          {b?.required && (
            <Section title="BOZP">
              <li className="py-2 text-[14px] text-navy">{b.state === 'MISSING' ? 'Školení chybí' : b.state === 'EXPIRED' ? 'Školení propadlo' : `Platné do ${fmtDate(b.validUntil)}${b.state === 'EXPIRING' ? ` · vyprší za ${b.daysLeft} dní` : ''}`}</li>
            </Section>
          )}
          <button type="button" onClick={() => onUpload()} className="my-4 h-10 w-full text-sm font-semibold border border-[rgba(13,33,79,0.25)] hover:border-navy inline-flex items-center justify-center gap-2"><Upload className="w-4 h-4" />Nahrát dokument do složky</button>
        </div>
      </aside>
    </div>
  )
}

export function UploadModal({ people, presetPerson, presetType, presetName, onClose }: { people: typeof DEMO_TEAM; presetPerson: string; presetType?: string; presetName?: string; onClose: () => void }) {
  const [file, setFile] = useState<File | null>(null)
  const [personId, setPersonId] = useState(presetPerson)
  const [name, setName] = useState(presetName ?? '')
  const [type, setType] = useState<string>(() => {
    if (presetType) return presetType
    const m = people.find(x => x.id === presetPerson)
    return m ? (TYPE_BY_EMPLOYMENT[m.employmentType] ?? 'Jiné') : 'HPP'
  })
  const [status, setStatus] = useState<StoredContractStatus>('SIGNED')
  const [signedAt, setSignedAt] = useState(new Date().toISOString().slice(0, 10))
  const [notes, setNotes] = useState('')
  const [drag, setDrag] = useState(false)
  const [saving, setSaving] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const pick = (f?: File | null) => {
    if (!f) return
    setFile(f)
    if (!name) setName(f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '))
  }
  const choosePerson = (id: string) => {
    setPersonId(id)
    const m = people.find(x => x.id === id)
    if (m) setType(TYPE_BY_EMPLOYMENT[m.employmentType] ?? type)
  }
  const ok = file && personId && name.trim()

  async function save() {
    if (!ok) return
    setSaving(true)
    await addStoredContract({ personId, name: name.trim(), type, status, signedAt: status === 'SIGNED' ? signedAt : null, notes: notes.trim() }, file!)
    const m = people.find(x => x.id === personId)
    if (m) pushNotification({ recipientEmail: m.email, title: 'Nová smlouva v Dokumentech', body: `${name.trim()} — najdeš ji v Můj účet → Dokumenty.`, href: '/profile?tab=dokumenty' })
    setSaving(false)
    onClose()
  }

  const label = 'block text-[11px] font-bold uppercase tracking-[0.06em] text-navy/60 mb-1'
  const input = 'w-full border border-[rgba(13,33,79,0.25)] px-3 py-2 text-sm text-navy bg-white focus:outline-none focus:border-violet'

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-navy/60">
      <div className="bg-white border border-navy w-full max-w-lg">
        <div className="flex items-center justify-between px-5 py-3 border-b border-[rgba(13,33,79,0.14)]">
          <p className="font-headline text-navy text-[17px]" style={{ fontWeight: 600 }}>Nahrát smlouvu</p>
          <button type="button" onClick={onClose} aria-label="Zavřít" className="text-navy/60 hover:text-navy"><X className="w-5 h-5" /></button>
        </div>
        <div className="p-5 space-y-4">
          <div
            onDragOver={e => { e.preventDefault(); setDrag(true) }}
            onDragLeave={() => setDrag(false)}
            onDrop={e => { e.preventDefault(); setDrag(false); pick(e.dataTransfer.files[0]) }}
            onClick={() => inputRef.current?.click()}
            className={`border-2 border-dashed p-5 text-center cursor-pointer transition-colors ${drag ? 'border-violet bg-alice' : 'border-navy/25 hover:border-navy'}`}
          >
            <input ref={inputRef} type="file" accept="application/pdf,.pdf,image/*" className="hidden" onChange={e => pick(e.target.files?.[0])} />
            <Upload className="w-5 h-5 mx-auto text-navy/50" />
            <p className="text-sm text-navy mt-1">{file ? <b>{file.name}</b> : 'Přetáhni PDF nebo sken sem, nebo klikni'}</p>
          </div>
          <div>
            <label className={label}>Uživatel</label>
            <select value={personId} onChange={e => choosePerson(e.target.value)} className={input}>
              <option value="">Vyber uživatele</option>
              {people.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </div>
          <div>
            <label className={label}>Název smlouvy</label>
            <input value={name} onChange={e => setName(e.target.value)} placeholder="např. Pracovní smlouva, Dodatek č. 1" className={input} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={label}>Typ</label>
              <select value={type} onChange={e => setType(e.target.value)} className={input}>
                {CONTRACT_DOC_TYPES.map(t => <option key={t}>{t}</option>)}
              </select>
            </div>
            <div>
              <label className={label}>Stav</label>
              <select value={status} onChange={e => setStatus(e.target.value as StoredContractStatus)} className={input}>
                <option value="SIGNED">Podepsaná</option>
                <option value="UNSIGNED">Čeká na podpis</option>
              </select>
            </div>
          </div>
          {status === 'SIGNED' && (
            <div>
              <label className={label}>Datum podpisu</label>
              <input type="date" value={signedAt} onChange={e => setSignedAt(e.target.value)} className={input} />
            </div>
          )}
          <div>
            <label className={label}>Poznámka (nepovinné)</label>
            <input value={notes} onChange={e => setNotes(e.target.value)} className={input} />
          </div>
        </div>
        <div className="flex items-center justify-end gap-2 px-5 py-3 border-t border-[rgba(13,33,79,0.14)]">
          <button type="button" onClick={onClose} className="px-4 py-2 text-sm font-semibold text-navy border border-navy/30 hover:border-navy">Zrušit</button>
          <button type="button" onClick={save} disabled={!ok || saving} className="px-5 py-2 text-sm font-semibold bg-navy text-white hover:bg-violet disabled:opacity-40">
            {saving ? 'Ukládám…' : 'Uložit smlouvu'}
          </button>
        </div>
      </div>
    </div>
  )
}
