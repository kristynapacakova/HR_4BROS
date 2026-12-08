import { redirect } from 'next/navigation'

/** Přehled plnění je teď záložka ve Smlouvách. */
export default function PlneniPage() {
  redirect('/admin/smlouvy?tab=prehled')
}
