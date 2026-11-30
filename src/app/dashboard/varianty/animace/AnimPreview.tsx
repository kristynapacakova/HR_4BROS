'use client'

import { useState, type ReactNode } from 'react'
import { TearCountdown, StairsHop, DayScene, DoneBurst, dayPartNow, GiftBox, flipIn, drawDown, Ping, HoverCheck, type DayPart } from '../../DashboardAnimations'

function Tile({ n, title, desc, children, onReplay, light }: { n: string; title: string; desc: string; children: ReactNode; onReplay: () => void; light?: boolean }) {
  return (
    <section className="bg-white border border-[rgba(13,33,79,0.14)]">
      <div className={`relative ${light ? 'bg-alice text-navy' : 'bg-navy text-white'} h-48 flex items-center justify-center overflow-hidden`}>{children}</div>
      <div className="p-5 flex items-start gap-4">
        <span className="font-headline text-navy/30 text-[28px] leading-none" style={{ fontWeight: 600 }}>{n}</span>
        <div className="flex-1">
          <p className="font-headline text-navy text-[17px]" style={{ fontWeight: 600 }}>{title}</p>
          <p className="text-sm text-navy/60 mt-1">{desc}</p>
        </div>
        <button onClick={onReplay} className="px-3 py-1.5 text-sm font-semibold border border-[rgba(13,33,79,0.2)] hover:border-navy text-navy flex-shrink-0">↻ Znovu</button>
      </div>
    </section>
  )
}

export function AnimPreview() {
  const [r, setR] = useState([0, 0, 0, 0, 0, 0, 0, 0])
  const bump = (i: number) => setR(prev => prev.map((v, k) => (k === i ? v + 1 : v)))
  const [part, setPart] = useState<DayPart>(dayPartNow())

  return (
    <div className="grid md:grid-cols-2 gap-5">
      <Tile n="1" title="Odpočet jako trhací kalendář" desc="Pár lístků odletí a zastaví se na počtu dní do faktury/výplaty. V den termínu zmintoví a ukáže ✓." onReplay={() => bump(0)}>
        <div className="flex items-center gap-10">
          <TearCountdown key={r[0]} days={16} label="dní" />
          <TearCountdown key={'z' + r[0]} days={0} label="dní" />
        </div>
      </Tile>

      <Tile n="2" title="Schůdky 4B" desc="V hlavičce vlevo dole — schody vyrostou a na zlatý doskáče violet čtvereček. Kliknutím se přehraje znovu." onReplay={() => bump(1)}>
        <div className="scale-[2]"><StairsHop key={r[1]} /></div>
      </Tile>

      <Tile n="3" title="Pozdrav podle denní doby" desc="Malá scénka vedle „Hezké ráno / odpoledne / večer“. Ráno vychází slunce, přes den svítí, večer měsíc a hvězdy." onReplay={() => bump(2)}>
        <div className="flex flex-col items-center gap-4">
          <div key={r[2] + part} className="flex items-center gap-3">
            <div className="scale-[1.6] origin-right"><DayScene part={part} /></div>
            <p className="kicker text-gold text-[13px] ml-6">{part === 'rano' ? 'Hezké ráno' : part === 'den' ? 'Hezké odpoledne' : 'Hezký večer'}</p>
          </div>
          <div className="flex gap-1 text-xs">
            {(['rano', 'den', 'vecer'] as DayPart[]).map(p => (
              <button key={p} onClick={() => setPart(p)} className={`px-2.5 py-1 font-semibold ${part === p ? 'bg-gold text-navy' : 'bg-white/10 text-white'}`}>{p === 'rano' ? 'ráno' : p === 'den' ? 'den' : 'večer'}</button>
            ))}
          </div>
        </div>
      </Tile>

      <Tile n="4" title="Všechno hotovo" desc="Když odškrtáš všechny úkoly, z ✓ v kartě „Čeká na tebe“ vyskočí brandové čtverečky." onReplay={() => bump(3)}>
        <div className="bg-white text-navy p-5 w-72">
          <p className="font-headline text-[17px] mb-2" style={{ fontWeight: 600 }}>Čeká na tebe</p>
          <p className="flex items-center gap-3 py-2 font-semibold">
            <span className="relative w-7 h-7 bg-mint flex items-center justify-center" style={{ animation: 'dash-pop .4s ease-out' }} key={'c' + r[3]}>✓<DoneBurst run={r[3]} /></span>
            Máš hotovo, díky!
          </p>
        </div>
      </Tile>

      <div className="md:col-span-2 pt-4">
        <p className="kicker text-violet">Nové nápady</p>
        <p className="text-sm text-navy/60">Pro karty pod hlavičkou — jemné, ať to nepůsobí přeplácaně.</p>
      </div>

      <Tile light n="5" title="Dárek u narozenin" desc="V kartě Lidé má oslavenec vedle fotky malou krabičku, víčko občas poskočí." onReplay={() => bump(4)}>
        <div key={r[4]} className="bg-white p-4 w-72 flex items-center gap-3">
          <span className="w-10 h-10 bg-gold flex items-center justify-center font-headline text-navy text-sm" style={{ fontWeight: 600 }}>MB</span>
          <span className="flex-1"><span className="block text-sm font-semibold">Martin Beneš</span><span className="block text-[11px] text-navy/55">narozeniny 19. prosince</span></span>
          <GiftBox size={22} />
        </div>
      </Tile>

      <Tile light n="6" title="Kalendář se přiklapne" desc="Dlaždice s datem v Kalendáři akcí se postupně přiklapnou shora jako lístky trhacího kalendáře." onReplay={() => bump(5)}>
        <ul key={r[5]} className="bg-white p-4 w-72 space-y-2.5">
          {[['3', 'Snídaně s celou firmou'], ['18', 'Vánoční večírek 4Bros'], ['23', 'Kancelář zavřená']].map(([d, t], i) => (
            <li key={d} className="flex items-center gap-3">
              <span className={`${i === 0 ? 'bg-gold' : 'bg-alice'} w-11 py-1 text-center leading-none`} style={flipIn(i)}>
                <span className="block font-headline text-[18px]" style={{ fontWeight: 600 }}>{d}</span>
                <span className="block text-[9px] font-bold uppercase tracking-[0.08em]">pro</span>
              </span>
              <span className="text-sm font-semibold">{t}</span>
            </li>
          ))}
        </ul>
      </Tile>

      <Tile light n="7" title="Novinky od HR" desc="Fialové linky se vykreslí shora dolů a u nejnovější zprávy jemně pulzuje tečka." onReplay={() => bump(6)}>
        <ul key={r[6]} className="bg-white p-4 w-72 space-y-3">
          {[['BOZP · 1. 5. 2026', 'BOZP školení'], ['Obecné · 1. 3. 2025', 'Pravidla homeoffice']].map(([m, t], i) => (
            <li key={t} className="flex items-start gap-3">
              <span className="w-1 self-stretch bg-violet" style={drawDown(i)} />
              <span className="flex-1"><span className="block text-[11px] text-navy/50">{m}</span><span className="block text-sm font-semibold">{t}</span></span>
              {i === 0 && <span className="mt-1"><Ping /></span>}
            </li>
          ))}
        </ul>
      </Tile>

      <Tile light n="8" title="Odškrtnutí na hover" desc="Když najedeš myší na úkol, čtvereček se zaplní mint a vykreslí se ✓ — hned je jasné, že na to máš kliknout." onReplay={() => bump(7)}>
        <div className="bg-white p-4 w-72">
          <p className="text-[11px] text-navy/50 mb-2">najeď myší ↓</p>
          {['Nahraj svou fotku', 'Projdi školení BOZP'].map(t => (
            <div key={t} className="group flex items-center gap-3 py-2 cursor-pointer">
              <HoverCheck />
              <span className="text-sm font-semibold group-hover:text-violet">{t}</span>
            </div>
          ))}
        </div>
      </Tile>
    </div>
  )
}
