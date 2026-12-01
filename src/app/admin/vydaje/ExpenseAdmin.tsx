'use client'

import { ReceiptLink } from '@/components/ReceiptLink'
import { useEffect, useRef, useState } from 'react'
import { CheckCircle2, XCircle, Clock, FileText, Pencil, Trash2, Plus } from 'lucide-react'
import { DEMO_TEAM, DEDUCTION_CATEGORIES, EXPENSE_CATEGORIES, PERSONA_EMAIL_BY_ID, type ExpenseRequest } from '@/lib/mock-data'
import { saveReceiptFile } from '@/lib/receipt-file-client'
import { useIsActive } from '@/lib/user-status-client'
import { termAt, sickDeductionFor } from '@/lib/pay-client'
import { loadExpenseRequests, saveExpenseRequests, EXPENSE_CHANGED_EVENT } from '@/lib/expense-client'
import { pushNotification } from '@/lib/notifications-client'

function fmt(n: number) {
  return new Intl.NumberFormat('cs-CZ', { style: 'currency', currency: 'CZK', maximumFractionDigits: 0 }).format(n)
}

const MONTH_NAMES_CZ = ['leden','únor','březen','duben','květen','červen','červenec','srpen','září','říjen','listopad','prosinec']
const CATEGORY_LABEL = Object.fromEntries([...EXPENSE_CATEGORIES, ...DEDUCTION_CATEGORIES].map((c) => [c.value, c.label]))
const workDays = (from: string, to: string) => { let n = 0; for (let d = new Date(from); d <= new Date(to); d.setDate(d.getDate() + 1)) { const w = d.getDay(); if (w !== 0 && w !== 6) n++ } return n }
const dm = (iso: string) => { const [, m, d] = iso.split('-').map(Number); return `${d}. ${m}.` }
const sickTitleOf = (from: string, to: string) => `Neschopenka ${dm(from)}–${dm(to)} ${to.slice(0, 4)}`
const sickDays = (from: string, to: string) => Math.round((new Date(to).getTime() - new Date(from).getTime()) / 86400000) + 1
/** částka u dokladu; neschopenka bez náhrady = jen evidence */
const amountLabel = (r: ExpenseRequest) => (r.sign === 'MINUS' ? `−${fmt(r.amount)}` : r.amount > 0 ? `+${fmt(r.amount)}` : r.category === 'NESCHOPENKA' ? 'náhrada —' : fmt(0))

function EditForm({ req, onSave, onCancel }: {
  req: ExpenseRequest
  onSave: (patch: Partial<ExpenseRequest>) => void
  onCancel: () => void
}) {
  const [title, setTitle] = useState(req.title)
  const [amount, setAmount] = useState(String(req.amount))
  const [category, setCategory] = useState(req.category)
  const [month, setMonth] = useState(req.month)
  const [year, setYear] = useState(req.year)
  const [sickFrom, setSickFrom] = useState(req.sickFrom ?? '')
  const [sickTo, setSickTo] = useState(req.sickTo ?? '')
  const isSick = category === 'NESCHOPENKA'

  return (
    <div className="mt-3 pt-3 border-t border-slate-100 space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-medium text-slate-500 mb-1">Co to bylo</label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full px-3 py-2 border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-violet focus:border-transparent"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-500 mb-1">Kategorie</label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full px-3 py-2 border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-violet focus:border-transparent"
          >
            {(req.sign === 'MINUS' ? DEDUCTION_CATEGORIES : EXPENSE_CATEGORIES.filter((c) => c.value !== 'SPORT')).map((c) => (
              <option key={c.value} value={c.value}>{c.label}</option>
            ))}
          </select>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-3">
        <div>
          <label className="block text-xs font-medium text-slate-500 mb-1">{isSick ? 'Srážka za nemoc (Kč)' : 'Částka (Kč)'}</label>
          <input
            type="number"
            min={isSick ? 0 : 1}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="w-full px-3 py-2 border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-violet focus:border-transparent"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-500 mb-1">Měsíc</label>
          <select
            value={month}
            onChange={(e) => setMonth(Number(e.target.value))}
            className="w-full px-3 py-2 border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-violet focus:border-transparent"
          >
            {MONTH_NAMES_CZ.map((name, i) => (
              <option key={name} value={i + 1}>{name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-500 mb-1">Rok</label>
          <input
            type="number"
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            className="w-full px-3 py-2 border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-violet focus:border-transparent"
          />
        </div>
      </div>
      {isSick && (() => { const c = sickDeductionFor(req.employeeId, sickFrom, sickTo); return c ? (
        <p className="text-xs text-navy/70">Podle Pravidel: {c.days} dní · náhrada {fmt(c.compensation)} · srážka <b>−{fmt(c.deduction)}</b>{' '}
          <button type="button" onClick={() => setAmount(String(c.deduction))} className="font-semibold text-violet hover:underline">použít</button></p>
      ) : null })()}
      {isSick && (
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-xs font-medium text-slate-500">Neschopenka od
            <input type="date" value={sickFrom} onChange={(e) => setSickFrom(e.target.value)} className="mt-1 w-full px-3 py-2 border border-slate-200 text-sm" />
          </label>
          <label className="block text-xs font-medium text-slate-500">do
            <input type="date" value={sickTo} min={sickFrom} onChange={(e) => setSickTo(e.target.value)} className="mt-1 w-full px-3 py-2 border border-slate-200 text-sm" />
          </label>
        </div>
      )}
      <div className="flex items-center gap-2">
        <button
          onClick={() => onSave({
            title: isSick && sickFrom && sickTo ? sickTitleOf(sickFrom, sickTo) : title.trim(),
            amount: amount === '' ? req.amount : Math.max(0, Number(amount)), sign: isSick ? 'MINUS' : req.sign, category, month, year,
            ...(isSick ? { sickFrom, sickTo } : {}),
          })}
          className="px-4 py-2 bg-gold hover:bg-gold-dark hover:text-white text-navy font-bold uppercase tracking-wide text-sm font-medium rounded-full transition-colors"
        >
          Uložit změny
        </button>
        <button onClick={onCancel} className="px-4 py-2 text-sm font-medium text-slate-500 hover:text-navy transition-colors">
          Zrušit
        </button>
      </div>
    </div>
  )
}

/**
 * HR zadá za konkrétního člověka položku do odměny — rovnou schválenou:
 * proplacení (+) nebo srážku (−) za nemoc, neplacené volno apod. Srážky zadává jen HR.
 */
function AddForExpense({ requests, onDone }: { requests: ExpenseRequest[]; onDone: () => void }) {
  const isActive = useIsActive()
  const people = DEMO_TEAM.filter(m => isActive(m.id)).sort((a, b) => a.name.localeCompare(b.name, 'cs'))
  const now = new Date()
  const [kind, setKind] = useState<'PLUS' | 'MINUS'>('PLUS')
  const [personId, setPersonId] = useState('')
  const [title, setTitle] = useState('')
  const [category, setCategory] = useState('REPREZENTACE')
  const [amount, setAmount] = useState('')
  const [month, setMonth] = useState(now.getMonth() + 1)
  const [year, setYear] = useState(now.getFullYear())
  const [sickFrom, setSickFrom] = useState('')
  const [sickTo, setSickTo] = useState('')
  const isMinus = kind === 'MINUS'
  const isSick = category === 'NESCHOPENKA'
  const withDates = isSick || category === 'SRAZKA_NEMOC' || category === 'SRAZKA_VOLNO'
  const datesOk = !!sickFrom && !!sickTo && sickTo >= sickFrom
  const fileRef = useRef<HTMLInputElement>(null)
  const amt = Number(amount)
  const label = CATEGORY_LABEL[category] ?? ''
  const autoTitle = withDates && datesOk ? (isSick ? sickTitleOf(sickFrom, sickTo) : `${label} ${dm(sickFrom)}–${dm(sickTo)} ${sickTo.slice(0, 4)}`) : ''
  const valid = personId && (isSick ? datesOk && amt >= 0 : withDates ? datesOk && amt > 0 : title.trim() && amt > 0)
  const switchKind = (k: 'PLUS' | 'MINUS') => { setKind(k); setCategory(k === 'MINUS' ? 'SRAZKA_NEMOC' : 'REPREZENTACE'); setAmount('') }
  const setFrom = (v: string) => { setSickFrom(v); if (v) { setMonth(Number(v.slice(5, 7))); setYear(Number(v.slice(0, 4))) } }
  // návrh srážky podle Pravidel: nemoc = rozdíl mzdy a náhrady (1.–14. den), volno = pracovní dny × denní sazba
  const suggest = (() => {
    if (!personId || !datesOk || !isMinus) return null
    const t = termAt(personId, Number(sickFrom.slice(0, 4)), Number(sickFrom.slice(5, 7)))
    if (!t) return null
    if (category === 'SRAZKA_NEMOC') return sickDeductionFor(personId, sickFrom, sickTo)?.deduction ?? null
    if (category === 'SRAZKA_VOLNO') return Math.round(workDays(sickFrom, sickTo) * t.hourly * (t.hours / 21))
    return null
  })()
  const submit = () => {
    if (!valid) return
    const m = DEMO_TEAM.find(x => x.id === personId)!
    const file = fileRef.current?.files?.[0]
    const req: ExpenseRequest = {
      id: `exp-${Date.now()}`, employeeId: m.id, employeeName: m.name, title: autoTitle || title.trim(), amount: amt, sign: kind,
      ...(withDates ? { sickFrom, sickTo } : {}),
      currency: 'CZK', category, receiptName: file?.name ?? 'zadala HR', month, year, status: 'APPROVED',
      requestedAt: now.toISOString().slice(0, 10),
    }
    saveExpenseRequests([req, ...requests])
    if (file) void saveReceiptFile(req.id, file)
    const email = PERSONA_EMAIL_BY_ID[m.id]
    if (email) pushNotification({
      recipientEmail: email,
      title: isMinus ? 'HR zadala srážku z odměny' : 'HR ti přidala položku k proplacení',
      body: `${req.title}${amt > 0 ? ` — ${isMinus ? '−' : '+'}${fmt(amt)}` : ''} (${MONTH_NAMES_CZ[month - 1]} ${year})`,
      href: '/payslips',
    })
    onDone()
  }
  const inp = 'w-full px-3 py-2 border border-[rgba(13,33,79,0.14)] text-sm bg-white focus:outline-none focus:border-navy'
  return (
    <div className="bg-alice border border-[rgba(13,33,79,0.14)] p-5 space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <p className="font-headline text-navy flex-1" style={{ fontWeight: 600 }}>Zadat za člověka</p>
        <div className="flex border border-[rgba(13,33,79,0.14)] bg-white">
          {(['PLUS', 'MINUS'] as const).map(k => (
            <button key={k} type="button" onClick={() => switchKind(k)} className={`px-3 py-1.5 text-sm font-semibold ${kind === k ? 'bg-navy text-white' : 'text-navy/60 hover:text-navy'}`}>
              {k === 'PLUS' ? '+ Proplacení' : '− Srážka'}
            </button>
          ))}
        </div>
      </div>
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <label className="text-xs text-navy/60">Komu
          <select className={`${inp} mt-1`} value={personId} onChange={e => setPersonId(e.target.value)}>
            <option value="">Vyber člověka…</option>
            {people.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
        </label>
        <label className="text-xs text-navy/60">{isMinus ? 'Za co' : 'Kategorie'}
          <select className={`${inp} mt-1`} value={category} onChange={e => setCategory(e.target.value)}>
            {(isMinus ? DEDUCTION_CATEGORIES : EXPENSE_CATEGORIES.filter(c => c.value !== 'SPORT' && c.value !== 'NESCHOPENKA')).map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
        </label>
        {withDates ? (
          <div className="lg:col-span-2 grid grid-cols-2 gap-3">
            <label className="text-xs text-navy/60">Od
              <input type="date" className={`${inp} mt-1`} value={sickFrom} onChange={e => setFrom(e.target.value)} />
            </label>
            <label className="text-xs text-navy/60">Do (poslední den)
              <input type="date" className={`${inp} mt-1`} value={sickTo} min={sickFrom} onChange={e => setSickTo(e.target.value)} />
            </label>
          </div>
        ) : (
          <label className="text-xs text-navy/60 lg:col-span-2">{isMinus ? 'Popis srážky' : 'Co to bylo'}
            <input className={`${inp} mt-1`} value={title} onChange={e => setTitle(e.target.value)} placeholder={isMinus ? 'např. nevrácené vybavení' : 'např. Oběd s klientem'} />
          </label>
        )}
        <label className="text-xs text-navy/60">{isSick ? 'Náhrada (Kč, nepovinné)' : isMinus ? 'Srážka (Kč)' : 'Částka k proplacení (Kč)'}
          <input type="number" min={isSick ? 0 : 1} className={`${inp} mt-1`} value={amount} onChange={e => setAmount(e.target.value)} />
          {suggest !== null && suggest > 0 && (
            <button type="button" onClick={() => setAmount(String(suggest))} className="mt-1 text-[11px] font-semibold text-violet hover:underline">Podle Pravidel: {fmt(suggest)} — použít</button>
          )}
        </label>
        <label className="text-xs text-navy/60">{isMinus ? 'Strhnout z odměny za' : 'Proplatit s odměnou za'}
          <select className={`${inp} mt-1`} value={month} onChange={e => setMonth(Number(e.target.value))}>
            {MONTH_NAMES_CZ.map((n, i) => <option key={n} value={i + 1}>{n}</option>)}
          </select>
        </label>
        <label className="text-xs text-navy/60">Rok
          <input type="number" className={`${inp} mt-1`} value={year} onChange={e => setYear(Number(e.target.value))} />
        </label>
        <label className="text-xs text-navy/60">{isMinus ? 'Podklad' : 'Doklad'} <span className="text-navy/40">(nepovinné)</span>
          <input ref={fileRef} type="file" accept="image/*,.pdf" className="block w-full text-xs mt-2" />
        </label>
      </div>
      <div className="flex items-center gap-3">
        <p className="text-[11px] text-navy/50 flex-1">
          {isMinus ? 'Srážka se odečte z odměny (−) za zvolený měsíc. Zadává ji jen HR; člověk ji uvidí v Moje odměna a dostane upozornění.' : 'Položka je rovnou schválená a přičte se k odměně (+). Člověk ji uvidí v Moje odměna a dostane upozornění.'}
        </p>
        <button type="button" onClick={onDone} className="px-3 py-2 text-sm text-navy/60 hover:text-navy">Zrušit</button>
        <button type="button" onClick={submit} disabled={!valid} className="bg-navy text-white px-4 py-2 text-sm font-semibold hover:bg-violet disabled:opacity-40">
          {isSick && !(amt > 0) ? 'Přidat neschopenku' : `Přidat ${isMinus ? '−' : '+'}${amt > 0 ? fmt(amt) : ''}`}
        </button>
      </div>
    </div>
  )
}

export function ExpenseAdmin({ seedRequests }: { seedRequests: ExpenseRequest[] }) {
  const [requests, setRequests] = useState<ExpenseRequest[]>([])
  const [editingId, setEditingId] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)

  useEffect(() => {
    const refresh = () => setRequests(loadExpenseRequests(seedRequests))
    refresh()
    window.addEventListener(EXPENSE_CHANGED_EVENT, refresh)
    window.addEventListener('storage', refresh)
    return () => {
      window.removeEventListener(EXPENSE_CHANGED_EVENT, refresh)
      window.removeEventListener('storage', refresh)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const pending = requests.filter((r) => r.status === 'PENDING').sort((a, b) => a.requestedAt.localeCompare(b.requestedAt))
  const processed = requests.filter((r) => r.status !== 'PENDING').sort((a, b) => b.requestedAt.localeCompare(a.requestedAt))

  const setStatus = (id: string, status: 'APPROVED' | 'REJECTED') => {
    saveExpenseRequests(requests.map((r) => (r.id === id ? { ...r, status } : r)))
    const req = requests.find((r) => r.id === id)
    const email = req && PERSONA_EMAIL_BY_ID[req.employeeId]
    if (req && email) {
      pushNotification({
        recipientEmail: email,
        title: status === 'APPROVED' ? 'Doklad schválen' : 'Doklad zamítnut',
        body: `${req.title} — ${fmt(req.amount)}`,
        href: '/payslips',
      })
    }
  }

  const saveEdit = (id: string, patch: Partial<ExpenseRequest>) => {
    saveExpenseRequests(requests.map((r) => (r.id === id ? { ...r, ...patch } : r)))
    setEditingId(null)
  }

  const deleteReq = (id: string) => {
    saveExpenseRequests(requests.filter((r) => r.id !== id))
    setEditingId(null)
  }

  return (
    <div className="space-y-6">
      {adding ? <AddForExpense requests={requests} onDone={() => setAdding(false)} /> : (
        <div className="flex justify-end">
          <button type="button" onClick={() => setAdding(true)} className="inline-flex items-center gap-1.5 bg-gold text-navy px-3 py-2 text-[12px] font-bold uppercase tracking-[0.06em] hover:bg-navy hover:text-white transition-colors">
            <Plus className="w-3.5 h-3.5" />Zadat za člověka (proplacení / srážka)
          </button>
        </div>
      )}
      {/* Čekající */}
      <div className="bg-white border border-[rgba(13,33,79,0.14)] overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center gap-3">
          <h3 className="font-headline font-semibold text-navy">Čeká na schválení</h3>
          {pending.length > 0 && (
            <span className="bg-gold text-navy text-xs font-bold px-2 py-0.5">{pending.length}</span>
          )}
        </div>
        {pending.length === 0 ? (
          <div className="px-6 py-10 text-center">
            <Clock className="w-10 h-10 text-slate-200 mx-auto mb-3" />
            <p className="text-slate-400 text-sm">Žádné čekající doklady</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-50">
            {pending.map((r) => (
              <div key={r.id} className="px-6 py-4">
                <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-navy">{r.employeeName}</p>
                    <p className="text-sm text-slate-600 flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                      {r.title} — <span className="font-medium">{amountLabel(r)}</span>
                    </p>
                    <p className="text-xs text-slate-400">
                      {CATEGORY_LABEL[r.category] ?? r.category}{r.sickFrom && r.sickTo ? ` (${sickDays(r.sickFrom, r.sickTo)} dní)` : ''} · <ReceiptLink requestId={r.id} fileName={r.receiptName} /> · {MONTH_NAMES_CZ[r.month - 1]} {r.year}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <button
                      onClick={() => setStatus(r.id, 'APPROVED')}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-navy hover:bg-violet text-white text-xs font-semibold transition-colors"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Schválit
                    </button>
                    <button
                      onClick={() => setStatus(r.id, 'REJECTED')}
                      className="flex items-center gap-1.5 px-3 py-1.5 border border-[rgba(13,33,79,0.2)] hover:border-navy text-navy text-xs font-semibold transition-colors"
                    >
                      <XCircle className="w-3.5 h-3.5" /> Zamítnout
                    </button>
                    <button
                      onClick={() => setEditingId(editingId === r.id ? null : r.id)}
                      className="p-1.5 text-slate-300 hover:text-violet rounded-full hover:bg-violet/5 transition-colors"
                      title="Upravit"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => deleteReq(r.id)}
                      className="p-1.5 text-slate-300 hover:text-navy transition-colors"
                      title="Smazat"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                {editingId === r.id && (
                  <EditForm req={r} onSave={(patch) => saveEdit(r.id, patch)} onCancel={() => setEditingId(null)} />
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Historie */}
      {processed.length > 0 && (
        <div className="bg-white border border-[rgba(13,33,79,0.14)] overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100">
            <h3 className="font-headline font-semibold text-navy">Vyřízené · doklady, neschopenky a srážky</h3>
          </div>
          <div className="divide-y divide-slate-50">
            {processed.map((r) => (
              <div key={r.id} className="px-6 py-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm text-navy">{r.employeeName} — {r.title}</p>
                    <p className="text-xs text-slate-400">{MONTH_NAMES_CZ[r.month - 1]} {r.year} · <ReceiptLink requestId={r.id} fileName={r.receiptName} /></p>
                  </div>
                  <div className="flex items-center gap-3 flex-shrink-0">
                    <span className="text-sm font-semibold text-navy">{amountLabel(r)}</span>
                    {r.status === 'APPROVED' ? (
                      <span className="flex items-center gap-1 text-[11px] font-semibold text-navy/55">
                        <CheckCircle2 className="w-3 h-3" /> Schváleno
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 text-[11px] font-semibold text-navy bg-alice px-2 py-0.5">
                        <XCircle className="w-3 h-3" /> Zamítnuto
                      </span>
                    )}
                    <button
                      onClick={() => setEditingId(editingId === r.id ? null : r.id)}
                      className="p-1.5 text-slate-300 hover:text-violet rounded-full hover:bg-violet/5 transition-colors"
                      title="Upravit"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => deleteReq(r.id)}
                      className="p-1.5 text-slate-300 hover:text-navy transition-colors"
                      title="Smazat"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                {editingId === r.id && (
                  <EditForm req={r} onSave={(patch) => saveEdit(r.id, patch)} onCancel={() => setEditingId(null)} />
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
