'use client'

import { DEMO_TEAM } from './mock-data'
import { loadTeamProfiles, saveTeamProfile } from './team-profile-client'

/**
 * Osobní údaje z Můj účet, které se používají ve smlouvách (adresa, IČO, místo podnikání; datum narození je v medailonku).
 * Směr: ze SMLOUVY se doplní PROFIL — když HR vyplní údaj při vytváření smlouvy a v profilu chybí, uloží se tam.
 * Demo: localStorage po lidech. Ostrá verze: sloupce v tabulce Person.
 */
export interface ProfileData { address?: string; icoNumber?: string; businessAddress?: string }
const key = (id: string) => `fb-profile-data:${id}`
export const PROFILE_DATA_CHANGED_EVENT = 'fb-profile-data-changed'

export function loadProfileData(personId: string): ProfileData {
  try { return JSON.parse(localStorage.getItem(key(personId)) ?? '{}') } catch { return {} }
}
export function saveProfileData(personId: string, patch: ProfileData) {
  try { localStorage.setItem(key(personId), JSON.stringify({ ...loadProfileData(personId), ...patch })) } catch { /* noop */ }
  window.dispatchEvent(new Event(PROFILE_DATA_CHANGED_EVENT))
}

/** Údaje pro smlouvu: z profilu (nebo výchozích dat). */
export function personDataForContract(personId: string) {
  const m = DEMO_TEAM.find(x => x.id === personId)
  const d = loadProfileData(personId)
  const birthday = loadTeamProfiles()[personId]?.birthday ?? m?.birthday ?? ''
  return { birthday: birthday ?? '', address: d.address ?? '', icoNumber: d.icoNumber ?? m?.icoNumber ?? '', businessAddress: d.businessAddress ?? '' }
}

/** Doplnit profil ze smlouvy — jen prázdné údaje, nic nepřepisuje. Vrací, co se doplnilo. */
export function fillProfileFromContract(personId: string, v: { birthday?: string; address?: string; icoNumber?: string; businessAddress?: string }): string[] {
  const filled: string[] = []
  const cur = personDataForContract(personId)
  const patch: ProfileData = {}
  if (v.address?.trim() && !cur.address) { patch.address = v.address.trim(); filled.push('bydliště') }
  if (v.icoNumber?.trim() && !cur.icoNumber) { patch.icoNumber = v.icoNumber.trim(); filled.push('IČO') }
  if (v.businessAddress?.trim() && !cur.businessAddress) { patch.businessAddress = v.businessAddress.trim(); filled.push('místo podnikání') }
  if (Object.keys(patch).length) saveProfileData(personId, patch)
  if (v.birthday?.trim() && !cur.birthday) { saveTeamProfile(personId, { birthday: v.birthday.trim() }); filled.push('datum narození') }
  return filled
}
