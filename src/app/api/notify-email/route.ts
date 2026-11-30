import { NextResponse } from 'next/server'
import nodemailer from 'nodemailer'
import { auth } from '@/lib/auth'

/**
 * E-mail ke každé notifikaci (zvonek + e-mail). Posílá přes SMTP, jen když je nastavené:
 *   SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM (např. "4Bros HR <hr@fourbros.cz>"), APP_URL
 * Bez nastavení nic neposílá (demo) a vrátí { sent: false }. Slack zatím ne.
 * Ostrá verze: posílat ze serveru při vzniku události (ne z prohlížeče), s frontou a opakováním.
 */
export async function POST(req: Request) {
  const session = await auth()
  if (!session?.user) return NextResponse.json({ sent: false, reason: 'unauthorized' }, { status: 401 })
  const { to, subject, text, href } = (await req.json()) as { to?: string; subject?: string; text?: string; href?: string }
  if (!to || !subject) return NextResponse.json({ sent: false, reason: 'missing' }, { status: 400 })
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM, APP_URL } = process.env
  if (!SMTP_HOST || !MAIL_FROM) return NextResponse.json({ sent: false, reason: 'SMTP není nastavené (demo)' })
  const transport = nodemailer.createTransport({
    host: SMTP_HOST, port: Number(SMTP_PORT ?? 587), secure: Number(SMTP_PORT) === 465,
    auth: SMTP_USER ? { user: SMTP_USER, pass: SMTP_PASS } : undefined,
  })
  const link = href && APP_URL ? `${APP_URL.replace(/\/$/, '')}${href}` : ''
  await transport.sendMail({ from: MAIL_FROM, to, subject, text: [text, link && `Otevřít: ${link}`].filter(Boolean).join('\n\n') })
  return NextResponse.json({ sent: true })
}
