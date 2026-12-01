'use client'

import { ReceiptLink } from '@/components/ReceiptLink'
import { useEffect, useRef, useState } from 'react'
import { CheckCircle2, XCircle, Clock, FileText, Pencil, Trash2, Plus } from 'lucide-react'
import { DEMO_TEAM, EXPENSE_CATEGORIES, PERSONA_EMAIL_BY_ID, type ExpenseRequest } from '@/lib/mock-data'
import { saveReceiptFile } from '@/lib/receipt-file-client'
import { useIsActive } from '@/lib/user-status-client'
import { loadExpenseRequests, saveExpenseRequests, EXPENSE_CHANGED_EVENT } from '@/lib/expense-client'
import { pushNotification } from '@/lib/notifications-client'

function fmt(n: number) {
  return new Intl.NumberFormat('cs-CZ', { style: 'currency', currency: 'CZK', maximumFractionDigits: 0 }).format(n)
}

const MONTH_NAMES_CZ = ['leden','únor','březen','duben','květen','červen','červenec','srpen','září','říjen','listopad','prosinec']
const CATEGORY_LABEL = Object.fromEntries(EXPENSE_CATEGORIES.map((c) => [c.value, c.label]))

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
            {EXPENSE_CATEGORIES.filter((c) => c.value !== 'SPORT').map((c) => (
              <option key={c.value} value={c.value}>{c.label}</option>
            ))}
          </select>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-3">
        <div>
          <label className="block text-xs font-medium text-slate-500 mb-1">Částka (Kč)</label>
          <input
            type="number"
            min={1}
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
      <div className="flex items-center gap-2">
        <button
          onClick={() => onSave({ title: title.trim(), amount: Number(amount) || req.amount, sign: 'PLUS', category, month, year })}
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

/** HR zadá doklad / výdaj k proplacení za konkrétního člověka — rovnou schválený, přičte se k odměně za zvolený měsíc. */
function AddForExpense({ requests, onDone }: { requests: ExpenseRequest[]; onDone: () => void }) {
  const isActive = useIsActive()
  const people = DEMO_TEAM.filter(m => isActive(m.id)).sort((a, b) => a.name.localeCompare(b.name, 'cs'))
  const now = new Date()
  const [personId, setPersonId] = useState('')
  const [title, setTitle] = useState('')
  const [category, setCategory] = useState('REPREZENTACE')
  const [amount, setAmount] = useState('')
  const [month, setMonth] = useState(now.getMonth() + 1)
  const [year, setYear] = useState(now.getFullYear())
  const fileRef = useRef<HTMLInputElement>(null)
  const amt = Number(amount)
  const valid = personId && title.trim() && amt > 0
  const submit = () => {
    if (!valid) return
    const m = DEMO_TEAM.find(x => x.id === personId)!
    const file = fileRef.current?.files?.[0]
    const req: ExpenseRequest = {
      id: `exp-${Date.now()}`, employeeId: m.id, employeeName: m.name, title: title.trim(), amount: amt, sign: 'PLUS',
      currency: 'CZK', category, receiptName: file?.name ?? 'zadala HR', month, year, status: 'APPROVED',
      requestedAt: now.toISOString().slice(0, 10),
    }
    saveExpenseRequests([req, ...requests])
    if (file) void saveReceiptFile(req.id, file)
    const email = PERSONA_EMAIL_BY_ID[m.id]
    if (email) pushNotification({ recipientEmail: email, title: 'HR ti přidala položku k proplacení', body: `${req.title} — +${fmt(amt)} (${MONTH_NAMES_CZ[month - 1]} ${year})`, href: '/payslips' })
    onDone()
  }
  const inp = 'w-full px-3 py-2 border border-[rgba(13,33,79,0.14)] text-sm bg-white focus:outline-none focus:border-navy'
  return (
    <div className="bg-alice border border-[rgba(13,33,79,0.14)] p-5 space-y-3">
      <p className="font-headline text-navy" style={{ fontWeight: 600 }}>Zadat doklad za člověka</p>
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <label className="text-xs text-navy/60">Komu
          <select className={`${inp} mt-1`} value={personId} onChange={e => setPersonId(e.target.value)}>
            <option value="">Vyber člověka…</option>
            {people.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
        </label>
        <label className="text-xs text-navy/60 lg:col-span-2">Co to bylo
          <input className={`${inp} mt-1`} value={title} onChange={e => setTitle(e.target.value)} placeholder="např. Oběd s klientem" />
        </label>
        <label className="text-xs text-navy/60">Kategorie
          <select className={`${inp} mt-1`} value={category} onChange={e => setCategory(e.target.value)}>
            {EXPENSE_CATEGORIES.filter(c => c.value !== 'SPORT').map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
        </label>
        <label className="text-xs text-navy/60">Částka k proplacení (Kč)
          <input type="number" min={1} className={`${inp} mt-1`} value={amount} onChange={e => setAmount(e.target.value)} />
        </label>
        <label className="text-xs text-navy/60">Proplatit s odměnou za
          <select className={`${inp} mt-1`} value={month} onChange={e => setMonth(Number(e.target.value))}>
            {MONTH_NAMES_CZ.map((n, i) => <option key={n} value={i + 1}>{n}</option>)}
          </select>
        </label>
        <label className="text-xs text-navy/60">Rok
          <input type="number" className={`${inp} mt-1`} value={year} onChange={e => setYear(Number(e.target.value))} />
        </label>
        <label className="text-xs text-navy/60">Doklad <span className="text-navy/40">(nepovinné)</span>
          <input ref={fileRef} type="file" accept="image/*,.pdf" className="block w-full text-xs mt-2" />
        </label>
      </div>
      <div className="flex items-center gap-3">
        <p className="text-[11px] text-navy/50 flex-1">Položka je rovnou schválená a přičte se k odměně (+). Člověk ji uvidí v Moje odměna a dostane upozornění.</p>
        <button type="button" onClick={onDone} className="px-3 py-2 text-sm text-navy/60 hover:text-navy">Zrušit</button>
        <button type="button" onClick={submit} disabled={!valid} className="bg-navy text-white px-4 py-2 text-sm font-semibold hover:bg-violet disabled:opacity-40">Přidat +{amt > 0 ? fmt(amt) : ''}</button>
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
        title: status === 'APPROVED' ? 'Doklad k proplacení schválen' : 'Doklad k proplacení zamítnut',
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
            <Plus className="w-3.5 h-3.5" />Zadat doklad za člověka
          </button>
        </div>
      )}
      {/* Čekající */}
      <div className="bg-white border border-[rgba(13,33,79,0.14)] overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center gap-3">
          <h3 className="font-headline font-semibold text-navy">Čekající doklady</h3>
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
                      {r.title} — <span className="font-medium">{r.sign === 'MINUS' ? '−' : '+'}{fmt(r.amount)}</span>
                    </p>
                    <p className="text-xs text-slate-400">
                      {CATEGORY_LABEL[r.category] ?? r.category} · <ReceiptLink requestId={r.id} fileName={r.receiptName} /> · {MONTH_NAMES_CZ[r.month - 1]} {r.year}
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
            <h3 className="font-headline font-semibold text-navy">Vyřízené doklady</h3>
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
                    <span className="text-sm font-semibold text-navy">
                      {r.sign === 'MINUS' ? '−' : '+'}{fmt(r.amount)}
                    </span>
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
