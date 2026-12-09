'use client'

import { useEffect, useState } from 'react'
import { DEMO_TEAM } from './mock-data'

/**
 * Smlouvy nahrané HR (naskenované / podepsané mimo portál) — přiřazené ke konkrétnímu člověku.
 *
 * Dnes: v prohlížeči (localStorage `fb-contract-files`), menší PDF i s obsahem (data URL).
 * Po napojení: tabulka Contract (+ Document se souborem v úložišti), vazba personId, stav podpisu.
 * Viz docs/predani/04-smlouvy-smernice-dokumenty.md.
 */
export type StoredContractStatus = 'SIGNED' | 'UNSIGNED'

export interface StoredContract {
  id: string
  personId: string
  /** název smlouvy, např. „Pracovní smlouva“, „Dodatek č. 1 — změna mzdy“ */
  name: string
  /** HPP / DPP / DPČ / IČO / Dodatek / GDPR (NDA je součástí smlouvy) / Jiné */
  type: string
  status: StoredContractStatus
  /** kdy byla podepsaná (YYYY-MM-DD) */
  signedAt: string | null
  notes: string
  uploadedAt: string
  /** archivováno (nezapočítává se do stavu, skryté v přehledu; jde dohledat) */
  archivedAt?: string | null
  archivedBy?: string | null
  fileName: string
  fileType: string
  size: number
  dataUrl?: string
}

export const CONTRACT_DOC_TYPES = ['HPP', 'DPP', 'DPČ', 'IČO', 'Mzdový výměr', 'Nájem kanceláře', 'Zpracovatelská', 'Předávací protokol', 'GDPR', 'Dodatek', 'Jiné'] as const

const KEY = 'fb-contract-files'
export const CONTRACT_FILES_CHANGED_EVENT = 'fb-contract-files-changed'
const MAX_INLINE_BYTES = 1_200_000

/**
 * Ukázkové podepsané dokumenty pro demo — v novém prohlížeči (bez uložených dat) by jinak všem všechno chybělo.
 * Záměrné mezery pro ukázku: Radek Pospíšil nemá GDPR, Tomáš Dvořák má zpracovatelskou k podpisu;
 * Jan Novák má starý mzdový výměr (mzda se změnila 10/2026), Adéle končí smlouva — to plyne z dat.
 */
function demoSeed(): StoredContract[] {
  const MAIN: Record<string, [string, string]> = { HPP: ['HPP', 'Pracovní smlouva'], DPP: ['DPP', 'Dohoda o provedení práce'], DPC: ['DPČ', 'Dohoda o pracovní činnosti'], ICO: ['IČO', 'Smlouva o poskytování služeb'] }
  const out: StoredContract[] = []
  DEMO_TEAM.forEach(m => {
    const d = m.startDate.toISOString().slice(0, 10)
    const add = (type: string, name: string, status: StoredContractStatus = 'SIGNED') => out.push({
      id: `demo-${m.id}-${type}`, personId: m.id, name, type, status, signedAt: status === 'SIGNED' ? d : null,
      notes: 'demo', uploadedAt: `${d}T09:00:00.000Z`, fileName: `${name}.pdf`, fileType: 'application/pdf', size: 0,
    })
    const [t, n] = MAIN[m.employmentType] ?? ['Jiné', 'Smlouva']
    add(t, n)
    if (m.employmentType === 'HPP') add('Mzdový výměr', 'Mzdový výměr')
    if (m.employmentType === 'ICO' && (m.officeAmount ?? 0) > 0) add('Nájem kanceláře', 'Smlouva o nájmu kancelářského místa')
    if (m.employmentType === 'ICO') add('Zpracovatelská', 'Zpracovatelská smlouva', m.id === 't4' ? 'UNSIGNED' : 'SIGNED')
    add('Předávací protokol', 'Předávací protokol')
    if (m.id !== 't14') add('GDPR', 'Souhlas se zpracováním osobních údajů')
    // ukázka dodatku — ve složce uživatele se řadí pod hlavní smlouvu
    if (m.id === 't8') add('Dodatek', 'Dodatek č. 1 — změna úvazku')
  })
  return out
}

export function loadStoredContracts(): StoredContract[] {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw === null) { const s = demoSeed(); localStorage.setItem(KEY, JSON.stringify(s)); return s }
    return JSON.parse(raw)
  } catch { return [] }
}

function write(list: StoredContract[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list))
  } catch {
    try { localStorage.setItem(KEY, JSON.stringify(list.map(c => ({ ...c, dataUrl: undefined })))) } catch { /* noop */ }
  }
  window.dispatchEvent(new Event(CONTRACT_FILES_CHANGED_EVENT))
}

export async function addStoredContract(input: Omit<StoredContract, 'id' | 'uploadedAt' | 'fileName' | 'fileType' | 'size' | 'dataUrl'>, file: File) {
  let dataUrl: string | undefined
  if (file.size <= MAX_INLINE_BYTES) {
    dataUrl = await new Promise<string>((res, rej) => {
      const r = new FileReader()
      r.onload = () => res(r.result as string)
      r.onerror = () => rej(r.error)
      r.readAsDataURL(file)
    })
  }
  const rec: StoredContract = {
    ...input,
    id: `sc-${Date.now()}`,
    uploadedAt: new Date().toISOString(),
    fileName: file.name, fileType: file.type, size: file.size, dataUrl,
  }
  write([rec, ...loadStoredContracts()])
  return rec
}

export function updateStoredContract(id: string, patch: Partial<StoredContract>) {
  write(loadStoredContracts().map(c => (c.id === id ? { ...c, ...patch } : c)))
}

/** Archivovat / vrátit z archivu (jen HR). */
export function archiveStoredContract(id: string, archived: boolean, by = 'HR') {
  write(loadStoredContracts().map(c => (c.id === id ? { ...c, archivedAt: archived ? new Date().toISOString() : null, archivedBy: archived ? by : null } : c)))
}

export function removeStoredContract(id: string) {
  write(loadStoredContracts().filter(c => c.id !== id))
}

export function useStoredContracts() {
  const [list, setList] = useState<StoredContract[]>([])
  useEffect(() => {
    const refresh = () => setList(loadStoredContracts())
    refresh()
    window.addEventListener(CONTRACT_FILES_CHANGED_EVENT, refresh)
    return () => window.removeEventListener(CONTRACT_FILES_CHANGED_EVENT, refresh)
  }, [])
  return list
}

const missing = (c?: StoredContract) => alert(c?.notes === 'demo' ? 'Ukázkový dokument — v demu bez souboru. Po napojení úložiště tu bude podepsané PDF.' : 'V demu se tenhle soubor neuložil (je moc velký). Po napojení úložiště půjde otevřít.')

export function openStoredContract(c: StoredContract) {
  if (!c.dataUrl) return missing(c)
  const w = window.open()
  if (!w) return
  if (c.fileType.startsWith('image/')) w.document.write(`<title>${c.name}</title><img src="${c.dataUrl}" style="max-width:100%">`)
  else w.document.write(`<title>${c.name}</title><iframe src="${c.dataUrl}" style="border:0;width:100%;height:100vh"></iframe>`)
}

export function downloadStoredContract(c: StoredContract) {
  if (!c.dataUrl) return missing(c)
  const a = document.createElement('a')
  a.href = c.dataUrl
  a.download = c.fileName
  a.click()
}
