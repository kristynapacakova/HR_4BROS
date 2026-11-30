'use client'

export interface AppNotification {
  id: string
  recipientEmail: string
  title: string
  body: string
  href?: string
  createdAt: string
  read: boolean
}

const KEY = 'fb-notifications'
export const NOTIFICATIONS_CHANGED_EVENT = 'fb-notifications-changed'

function readRaw(): AppNotification[] {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

function writeRaw(list: AppNotification[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list))
    window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED_EVENT))
  } catch { /* noop */ }
}

export function loadNotifications(seed: AppNotification[] = []): AppNotification[] {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return JSON.parse(raw)
    localStorage.setItem(KEY, JSON.stringify(seed))
    return seed
  } catch {
    return seed
  }
}

const OUTBOX = 'fb-email-outbox'
export interface OutboxEmail { to: string; subject: string; text: string; href?: string; at: string; sent: boolean }

/** Notifikace = zvonek v aplikaci + e-mail (SMTP přes /api/notify-email; bez nastavení jen záznam v odchozích). */
export function pushNotification(n: Omit<AppNotification, 'id' | 'createdAt' | 'read'>, opts: { email?: boolean } = {}) {
  writeRaw([
    { ...n, id: `ntf-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, createdAt: new Date().toISOString(), read: false },
    ...readRaw(),
  ])
  if (opts.email === false) return
  const mail: OutboxEmail = { to: n.recipientEmail, subject: n.title, text: n.body, href: n.href, at: new Date().toISOString(), sent: false }
  fetch('/api/notify-email', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(mail) })
    .then(r => r.json()).then((r: { sent?: boolean }) => logOutbox({ ...mail, sent: !!r.sent }))
    .catch(() => logOutbox(mail))
}
function logOutbox(m: OutboxEmail) {
  try {
    const list = JSON.parse(localStorage.getItem(OUTBOX) ?? '[]') as OutboxEmail[]
    localStorage.setItem(OUTBOX, JSON.stringify([m, ...list].slice(0, 200)))
  } catch { /* noop */ }
}
export function loadOutbox(): OutboxEmail[] {
  try { return JSON.parse(localStorage.getItem(OUTBOX) ?? '[]') } catch { return [] }
}

export function markRead(id: string) {
  writeRaw(readRaw().map((n) => (n.id === id ? { ...n, read: true } : n)))
}

export function markAllRead(recipientEmail: string) {
  writeRaw(readRaw().map((n) => (n.recipientEmail.toLowerCase() === recipientEmail.toLowerCase() ? { ...n, read: true } : n)))
}
