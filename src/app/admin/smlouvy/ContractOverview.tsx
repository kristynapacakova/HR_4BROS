'use client'

import { useRef, useState } from 'react'
import { Upload, Eye, Download, Trash2, X, ChevronDown, Search, Archive, ArchiveRestore } from 'lucide-react'
import type { ComplianceRow } from '@/app/admin/plneni/ComplianceClient'
import { DEMO_TEAM, TEAM_DEPARTMENTS, CONTRACT_TEMPLATES } from '@/lib/mock-data'
import { isFlowItem, flowIdOf, removeFlowContract, archiveFlowContract } from '@/lib/contract-flow-client'
import { useDocuments } from '@/lib/hr/documents-client'
import { DOC_KINDS, TYPE_SHORT, kindType, isRequiredDocType } from '@/lib/hr/documents'
import { useContractTemplates } from '@/lib/contract-template-client'
import { printFlowContract } from '@/lib/print-contract'
import { Avatar, personView, useProfiles } from '@/app/team/teamPeople'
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

/** malá značka chybějícího dokumentu v rozbaleném detailu */
function MissingDot() { return <span className="w-2.5 h-2.5 bg-navy flex-shrink-0" /> }

const GRID = 'grid grid-cols-[minmax(220px,1.2fr)_minmax(0,2.2fr)_96px_120px_28px] gap-3'
const Tag = ({ tone, children, onClick, title }: { tone: 'bad' | 'wait'; children: React.ReactNode; onClick?: () => void; title?: string }) => (
  <button type="button" onClick={onClick} title={title}
    className={`text-[10px] font-bold uppercase tracking-[0.04em] px-1.5 py-0.5 whitespace-nowrap ${tone === 'bad' ? 'bg-navy text-white hover:bg-violet' : 'bg-gold text-navy hover:bg-navy hover:text-white'}`}>{children}</button>
)

/**
 * Přehled smluv a plnění všech uživatelů po týmech (jedna tabulka).
 * U každého jen to, co chybí nebo čeká (štítky), jinak „Vše podepsáno“; vedle směrnice a BOZP.
 * Rozbalení řádku = všechny dokumenty s akcemi (otevřít, stáhnout, archivovat, smazat).
 */
export function ContractOverview({ compliance = [], onGoToSign }: { compliance?: ComplianceRow[]; onGoToSign?: () => void }) {
  const profiles = useProfiles()
  const { flow, docsOf, stateOf: docStateOf, kindOf, ctxOf } = useDocuments()
  const templates = useContractTemplates(CONTRACT_TEMPLATES)
  const flowOf = (c: StoredContract) => flow.find(f => f.id === flowIdOf(c))
  const openDoc = (c: StoredContract) => { const f = isFlowItem(c) ? flowOf(c) : null; if (f) printFlowContract(f, templates); else openStoredContract(c) }
  const downloadDoc = (c: StoredContract) => { const f = isFlowItem(c) ? flowOf(c) : null; if (f) printFlowContract(f, templates); else downloadStoredContract(c) }
  const [showArchive, setShowArchive] = useState(false)
  const archive = (c: StoredContract, on: boolean) => (isFlowItem(c) ? archiveFlowContract(flowIdOf(c), on) : archiveStoredContract(c.id, on))
  const [query, setQuery] = useState('')
  type F = 'problem' | 'all' | 'missing' | 'waiting' | 'ending' | 'other'
  const [filter, setFilter] = useState<F>('all')
  const [openId, setOpenId] = useState<string | null>(null)
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})
  const [upload, setUpload] = useState<{ personId: string; type?: string; name?: string } | null>(null)

  const isActive = useIsActive()
  // neaktivní uživatelé (Admin → Uživatelé) se v přehledu neukazují; jejich smlouvy zůstávají uložené
  const TEAM = DEMO_TEAM.filter(m => isActive(m.id))
  type M = typeof DEMO_TEAM[number]
  const of = (id: string) => docsOf(id, showArchive)
  const person = (id: string) => { const m = DEMO_TEAM.find(x => x.id === id)!; return personView(m, profiles[m.id]) }
  const comp = (id: string) => compliance.find(r => r.id === id)
  const endsIn = (m: M) => (m.contractTermType === 'URCITA' && m.contractEndDate ? daysTo(m.contractEndDate) : null)
  const is = {
    missing: (m: M) => docStateOf(m).state === 'missing',
    waiting: (m: M) => docStateOf(m).state === 'waiting',
    ending: (m: M) => { const d = endsIn(m); return d !== null && d <= 90 },
    other: (m: M) => { const r = comp(m.id); return !!r && (r.directives.missing.length > 0 || (r.bozp.required && r.bozp.state !== 'OK')) },
  }
  const problem = (m: M) => is.missing(m) || is.waiting(m) || is.ending(m) || is.other(m)
  const n = { missing: TEAM.filter(is.missing).length, waiting: TEAM.filter(is.waiting).length, ending: TEAM.filter(is.ending).length, other: TEAM.filter(is.other).length, problem: TEAM.filter(problem).length }
  const q = query.trim().toLowerCase()
  const people = [...TEAM]
    .filter(m => !q || m.name.toLowerCase().includes(q))
    .filter(m => filter === 'all' ? true : filter === 'problem' ? problem(m) : is[filter](m))
    .sort((a, b) => a.name.localeCompare(b.name, 'cs'))

  /** štítky jen u toho, co chybí nebo čeká na podpis */
  const DocTags = ({ m }: { m: M }) => {
    const tags: React.ReactNode[] = []
    DOC_KINDS.forEach(k => {
      const st = kindOf(m, k)
      if (st === 'missing' || st === 'outdated') {
        const label = st === 'outdated' ? 'Mzdový výměr · nový' : `${k.label} · chybí`
        const title = st === 'outdated' ? `Mzda se změnila od ${fmtDate(ctxOf(m).lastSalaryChange)} — nahraj nový výměr` : `${k.name(m.employmentType)} chybí — klikni a nahraj`
        tags.push(<Tag key={k.key} tone="bad" title={title} onClick={() => setUpload({ personId: m.id, type: kindType(k, m.employmentType), name: k.name(m.employmentType) })}>{label}</Tag>)
      } else if (st === 'waiting') {
        tags.push(<Tag key={k.key} tone="wait" title="Čeká na podpis — otevřít" onClick={() => setOpenId(m.id)}>{k.label} · k podpisu</Tag>)
      }
    })
    of(m.id).filter(c => !isRequiredDocType(c) && !c.archivedAt && c.status !== 'SIGNED').forEach(c =>
      tags.push(<Tag key={c.id} tone="wait" title={c.name} onClick={() => setOpenId(m.id)}>{c.name.replace(/ —.*/, '')} · k podpisu</Tag>))
    return tags.length ? <span className="flex flex-wrap gap-1.5">{tags}</span> : <span className="text-[12px] text-navy/40">Vše podepsáno</span>
  }
  const DirCell = ({ m }: { m: M }) => {
    const r = comp(m.id)
    if (!r) return <span />
    const d = r.directives
    return d.missing.length
      ? <span title={`Nepotvrzeno: ${d.missing.join(', ')}`} className="text-[11px] font-bold bg-navy text-white px-1.5 py-0.5">{d.acknowledged}/{d.required}</span>
      : <span className="text-[12px] text-navy/40">{d.acknowledged}/{d.required}</span>
  }
  const BozpCell = ({ m }: { m: M }) => {
    const b = comp(m.id)?.bozp
    if (!b || !b.required) return <span />
    if (b.state === 'MISSING') return <span className="text-[10px] font-bold uppercase bg-navy text-white px-1.5 py-0.5">Chybí</span>
    if (b.state === 'EXPIRED') return <span className="text-[10px] font-bold uppercase bg-navy text-white px-1.5 py-0.5">Propadlé</span>
    if (b.state === 'EXPIRING') return <span className="text-[10px] font-bold uppercase bg-gold text-navy px-1.5 py-0.5">Za {b.daysLeft} dní</span>
    return <span className="text-[12px] text-navy/40">do {b.validUntil ? new Date(b.validUntil).toLocaleDateString('cs-CZ', { month: 'numeric', year: '2-digit' }) : '—'}</span>
  }

  const strip: [F, string, string | number, string][] = [
    ['problem', 'V pořádku', `${TEAM.length - n.problem} / ${TEAM.length}`, 'má vše splněno'],
    ['missing', 'Chybí dokument', n.missing, 'nahrát nebo vystavit'],
    ['waiting', 'Čeká na podpis', n.waiting, 'jednatel nebo uživatel'],
    ['ending', 'Končí smlouva', n.ending, 'do 90 dní'],
    ['other', 'Směrnice · BOZP', n.other, 'nepotvrzeno nebo školení'],
  ]

  return (
    <div className="space-y-4">
      {/* pruh s čísly — kliknutím filtruje */}
      <div className="bg-navy text-white grid grid-cols-2 md:grid-cols-5">
        {strip.map(([k, l, v, sub], i) => {
          const on = filter === k
          return (
            <button key={k} type="button" onClick={() => setFilter(f => (f === k ? 'all' : k))} className={`text-left px-5 py-4 transition-colors ${i ? 'md:border-l border-white/10' : ''} ${on ? 'bg-white/10' : 'hover:bg-white/5'}`}>
              <span className="kicker text-gold block">{l}</span>
              <span className="block font-headline text-[26px] leading-tight mt-1" style={{ fontWeight: 600 }}>{v}</span>
              <span className="block text-[11px] text-white/55">{on && k === 'problem' ? 'zobrazeno: je co řešit' : sub}</span>
            </button>
          )
        })}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex border border-[rgba(13,33,79,0.14)] bg-white">
          {([['problem', `Je co řešit (${n.problem})`], ['all', `Všichni (${TEAM.length})`]] as [F, string][]).map(([k, l]) => (
            <button key={k} type="button" onClick={() => setFilter(k)} className={`px-3 py-1.5 text-sm font-semibold ${filter === k ? 'bg-navy text-white' : 'text-navy/60 hover:text-navy'}`}>{l}</button>
          ))}
        </div>
        <label className="relative flex-1 min-w-[200px] max-w-xs">
          <Search className="w-4 h-4 text-navy/40 absolute left-3 top-1/2 -translate-y-1/2" />
          <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Hledat uživatele" className="w-full border border-[rgba(13,33,79,0.25)] bg-white pl-9 pr-3 py-2 text-sm text-navy focus:outline-none focus:border-violet" />
        </label>
        <label className="inline-flex items-center gap-2 text-sm text-navy cursor-pointer">
          <input type="checkbox" checked={showArchive} onChange={e => setShowArchive(e.target.checked)} className="w-4 h-4 accent-violet" />
          Zobrazit archiv
        </label>
        <span className="flex-1" />
        <button type="button" onClick={() => setUpload({ personId: '' })} className="inline-flex items-center gap-2 border border-[rgba(13,33,79,0.25)] bg-white text-navy px-4 py-2 text-sm font-semibold hover:border-navy"><Upload className="w-4 h-4" />Nahrát dokument</button>
        {onGoToSign && <button type="button" onClick={onGoToSign} className="bg-gold text-navy px-4 py-2 text-[12px] font-bold uppercase tracking-[0.06em] hover:bg-navy hover:text-white">+ Nová smlouva</button>}
      </div>

      {people.length === 0 && <p className="bg-white border border-[rgba(13,33,79,0.14)] px-5 py-6 text-sm text-navy/50 text-center">{filter === 'all' ? 'Nikdo neodpovídá hledání.' : 'Všechno splněno.'}</p>}

      {TEAM_DEPARTMENTS.map(dept => {
        const all = TEAM.filter(m => m.department === dept)
        const members = people.filter(m => m.department === dept)
        if (!members.length) return null
        const okCount = all.filter(m => !problem(m)).length
        const isCollapsed = collapsed[dept] ?? false
        return (
          <section key={dept} className="bg-white border border-[rgba(13,33,79,0.14)]">
            <button type="button" onClick={() => setCollapsed(c => ({ ...c, [dept]: !isCollapsed }))}
              className="w-full flex items-center gap-3 px-5 py-3 text-left hover:bg-alice/40">
              <span className="w-3 h-3 flex-shrink-0" style={{ background: departmentColor(dept) }} />
              <span className="font-headline text-navy text-[16px]" style={{ fontWeight: 600 }}>{dept}</span>
              <span className="text-sm text-navy/55">{okCount} / {all.length} v pořádku</span>
              <ChevronDown className={`w-4 h-4 text-navy/40 ml-auto transition-transform ${isCollapsed ? '-rotate-90' : ''}`} />
            </button>

            {!isCollapsed && (
              <div className="overflow-x-auto"><div className="min-w-[760px]">
                <div className={`${GRID} items-center px-5 py-2.5 border-t border-[rgba(13,33,79,0.08)] text-[10px] font-bold uppercase tracking-[0.05em] text-navy/50`}>
                  <span>Uživatel</span><span>Smlouvy a dokumenty</span><span className="text-center">Směrnice</span><span className="text-center">BOZP</span><span />
                </div>
                <ul>
                  {members.map(m => {
                    const list = of(m.id)
                    const expanded = openId === m.id
                    const missingKinds = DOC_KINDS.filter(k => ['missing', 'outdated'].includes(kindOf(m, k)))
                    const d = endsIn(m)
                    return (
                      <li key={m.id} className="border-t border-[rgba(13,33,79,0.06)]">
                        <div className={`${GRID} items-center px-5 py-2.5 hover:bg-alice/30`}>
                          <button type="button" onClick={() => setOpenId(expanded ? null : m.id)} className="flex items-center gap-3 text-left group min-w-0">
                            <Avatar p={person(m.id)} size={32} fontSize={11} />
                            <span className="min-w-0">
                              <span className="block text-sm font-semibold text-navy truncate group-hover:text-violet">{m.name}</span>
                              <span className="block text-[11px] text-navy/50 truncate"><b className="font-semibold text-navy/70">{TYPE_SHORT[m.employmentType]}</b> · {m.position}
                                {d !== null && d <= 90 && <> · <span className={`font-semibold px-1 ${d < 0 ? 'bg-navy text-white' : 'bg-gold text-navy'}`}>{d < 0 ? 'smlouva skončila' : `končí za ${d} dní`}</span></>}
                              </span>
                            </span>
                          </button>
                          <DocTags m={m} />
                          <span className="text-center"><DirCell m={m} /></span>
                          <span className="text-center"><BozpCell m={m} /></span>
                          <button type="button" onClick={() => setOpenId(expanded ? null : m.id)} aria-label={expanded ? 'Sbalit' : 'Všechny dokumenty'} title="Všechny dokumenty" className="text-navy/40 hover:text-navy">
                            <ChevronDown className={`w-4 h-4 transition-transform ${expanded ? 'rotate-180' : ''}`} />
                          </button>
                        </div>
                        {expanded && (
                          <div className="px-5 pb-4">
                            <div className="ml-11 bg-white border border-[rgba(13,33,79,0.1)]">
                              <div className="flex items-center gap-3 px-4 py-2 border-b border-[rgba(13,33,79,0.08)]">
                                <span className="text-[10px] font-bold uppercase tracking-[0.06em] text-navy/55 flex-1">Všechny dokumenty</span>
                                <button type="button" onClick={() => setUpload({ personId: m.id })} className="text-xs font-semibold text-navy/60 hover:text-violet inline-flex items-center gap-1"><Upload className="w-3.5 h-3.5" />Nahrát dokument</button>
                              </div>
                              <ul className="divide-y divide-[rgba(13,33,79,0.06)]">
                                {list.length === 0 && missingKinds.length === 0 && <li className="px-4 py-3 text-sm text-navy/50">Zatím žádné dokumenty.</li>}
                                {list.map(c => (
                                  <li key={c.id} className={`flex flex-wrap items-center gap-3 px-4 py-2.5 ${c.archivedAt ? 'opacity-60' : ''}`}>
                                    <span className="flex-1 min-w-[200px] text-sm text-navy"><b className="font-semibold">{c.name}</b> <span className="text-navy/50 text-xs">· {c.type}{c.signedAt ? ` · podepsáno ${fmtDate(c.signedAt)}` : ''} · nahráno {fmtDate(c.uploadedAt)}{c.archivedAt ? ` · archivováno ${fmtDate(c.archivedAt)}` : ''}</span></span>
                                    {c.status !== 'SIGNED' && isFlowItem(c)
                                      ? <span className="text-[10px] font-bold uppercase tracking-[0.06em] bg-gold text-navy px-1.5 py-0.5">{c.notes}</span>
                                      : c.status === 'SIGNED'
                                      ? <span className="text-[11px] text-navy/45">Podepsaná</span>
                                      : <button type="button" onClick={() => updateStoredContract(c.id, { status: 'SIGNED', signedAt: new Date().toISOString().slice(0, 10) })} title="Označit jako podepsanou" className="text-[10px] font-bold uppercase tracking-[0.06em] bg-gold text-navy px-1.5 py-0.5 hover:bg-navy hover:text-white">Čeká na podpis · označit podepsanou</button>}
                                    <button type="button" onClick={() => openDoc(c)} className="p-1 text-navy/50 hover:text-navy" title="Otevřít"><Eye className="w-4 h-4" /></button>
                                    <button type="button" onClick={() => downloadDoc(c)} className="p-1 text-navy/50 hover:text-navy" title={isFlowItem(c) ? 'Stáhnout PDF' : 'Stáhnout'}><Download className="w-4 h-4" /></button>
                                    <button type="button" onClick={() => archive(c, !c.archivedAt)} className="p-1 text-navy/45 hover:text-navy" title={c.archivedAt ? 'Vrátit z archivu' : 'Archivovat (skryje se, nezapočítává se, jde dohledat)'}>{c.archivedAt ? <ArchiveRestore className="w-4 h-4" /> : <Archive className="w-4 h-4" />}</button>
                                    {isFlowItem(c)
                                      ? <button type="button" onClick={() => { if (confirm(c.status === 'SIGNED' ? `Smazat PODEPSANOU smlouvu „${c.name}“ u uživatele ${m.name}?\n\nZmizí i z jeho Dokumentů. Nejde to vrátit.` : `Smazat nepodepsanou smlouvu „${c.name}“ u uživatele ${m.name}?`)) removeFlowContract(flowIdOf(c)) }} className="p-1 text-navy/35 hover:text-navy" title="Smazat (jen HR)"><Trash2 className="w-4 h-4" /></button>
                                      : <button type="button" onClick={() => { if (confirm(`Smazat „${c.name}“ u uživatele ${m.name}?\n\nSoubor zmizí i z jeho Dokumentů. Nejde to vrátit.`)) removeStoredContract(c.id) }} className="p-1 text-navy/35 hover:text-navy" title="Smazat (jen HR)"><Trash2 className="w-4 h-4" /></button>}
                                  </li>
                                ))}
                                {missingKinds.map(k => (
                                  <li key={k.key} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                                    <MissingDot />
                                    <span className="flex-1 text-navy/60">{k.name(m.employmentType)} — chybí</span>
                                    <button type="button" onClick={() => setUpload({ personId: m.id, type: kindType(k, m.employmentType), name: k.name(m.employmentType) })} className="text-xs font-semibold bg-navy text-white px-3 py-1.5 hover:bg-violet">Nahrát</button>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          </div>
                        )}
                      </li>
                    )
                  })}
                </ul>
              </div></div>
            )}
          </section>
        )
      })}

      <p className="text-[11px] text-navy/50">
        <span className="font-bold uppercase bg-navy text-white px-1.5">Chybí</span> klikni a nahraj · <span className="font-bold uppercase bg-gold text-navy px-1.5">K podpisu</span> čeká na podpis · Vše podepsáno = povinné dokumenty podle typu spolupráce jsou hotové ·
        Směrnice = potvrzeno z povinných · BOZP jen HPP, DPP, DPČ (platí 12 měsíců). Rozbalením řádku uvidíš všechny dokumenty.
      </p>

      {upload && <UploadModal key={JSON.stringify(upload)} people={[...DEMO_TEAM].sort((a, b) => a.name.localeCompare(b.name, 'cs'))} presetPerson={upload.personId} presetType={upload.type} presetName={upload.name} onClose={() => setUpload(null)} />}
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
