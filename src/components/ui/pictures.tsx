/* The little pictures: garments, the things round them (a box, the truck, an
 * invoice), and what money goes on (fabric, thread, electricity, wages). Flat colour with a navy outline, drawn on a 48-unit
 * square. They only repeat what the words beside them say, so a screen reader
 * is told nothing about them. */

const INK = '#1e2748'
const GOLD = '#f7b23b'
const BLUE = '#7d95e0'
const SKY = '#86cdee'
const ROSE = '#f39a9a'
const SAGE = '#86cfa8'
const VIOLET = '#b49af0'
const SAND = '#dcc6a2'
const PAPER = '#ffffff'

const DRAWINGS = {
  // ── What's sewn ──
  shirt: <>
    <path d="M17 7 7 12l3 10 5-1.6V41h18V20.4l5 1.6 3-10-10-5-7 5z" fill={SKY} />
    <path d="M17 7l7 5-4 5.5L15.5 9zM31 7l-7 5 4 5.5L32.5 9z" fill={PAPER} />
    <path d="M24 12v29" /><path d="M24 22h.01M24 28h.01M24 34h.01" strokeWidth="2.6" /><path d="M27.5 22.5h4v4h-4z" fill={PAPER} strokeWidth="1.5" />
  </>,
  polo: <>
    <path d="M17 7 7 12l3 10 5-1.6V41h18V20.4l5 1.6 3-10-10-5z" fill={BLUE} />
    <path d="M17 7l7 7-5 4.5-4.5-9.5zM31 7l-7 7 5 4.5 4.5-9.5z" fill={GOLD} />
    <path d="M24 14v9" /><path d="M24 18h.01" strokeWidth="2.6" /><path d="M10 22l5-1.6M38 22l-5-1.6" stroke={GOLD} strokeWidth="2.2" />
  </>,
  tshirt: <>
    <path d="M17 7 7 12l3 10 5-1.6V41h18V20.4l5 1.6 3-10-10-5c-1.5 5-12.5 5-14 0z" fill={GOLD} />
    <path d="M19 26h10M21 30h6" stroke={PAPER} strokeWidth="2.6" />
  </>,
  batik: <>
    <path d="M17 7 7 12l3 10 5-1.6V41h18V20.4l5 1.6 3-10-10-5-7 5z" fill="#c98a4b" />
    <path d="M17 7l7 5-4 5.5L15.5 9zM31 7l-7 5 4 5.5L32.5 9z" fill="#f3d9ae" />
    <path d="M24 12v29" />
    <path d="M19 23l1.8 2-1.8 2-1.8-2zM29 23l1.8 2-1.8 2-1.8-2zM19 32l1.8 2-1.8 2-1.8-2zM29 32l1.8 2-1.8 2-1.8-2z" fill="#f3d9ae" stroke="none" />
  </>,
  jacket: <>
    <path d="M18 7 10 11 5 34l6 2 4-14v19h18V22l4 14 6-2-5-23-8-4-6 4z" fill={VIOLET} />
    <path d="M18 7l6 4 6-4 2 6-8 4-8-4z" fill={PAPER} />
    <path d="M24 17v24M19 28l-2 6M29 28l2 6" />
  </>,
  chefJacket: <>
    <path d="M17 7 7 12l3 10 5-1.6V41h18V20.4l5 1.6 3-10-10-5-7 3z" fill={PAPER} />
    <path d="M17 7l7 4 7-4 .500 5.5L24 15l-7.5-2.5z" fill={ROSE} />
    <path d="M28 14v27" /><path d="M20 21h.01M25 21h.01M20 27h.01M25 27h.01M20 33h.01M25 33h.01" strokeWidth="2.8" />
  </>,
  trousers: <>
    <path d="M14 7h20l3 34h-9.5L24 20l-3.5 21H11z" fill={BLUE} />
    <path d="M14 7h20l.500 6h-21z" fill={GOLD} /><path d="M24 13v7" />
  </>,
  skirt: <>
    <path d="M17 8h14l9 31c-10 3.5-22 3.5-32 0z" fill={ROSE} />
    <path d="M17 8h14l1.5 5h-17z" fill={PAPER} /><path d="M20 18l-3.5 21M28 18l3.5 21M24 18v23" />
  </>,
  apron: <>
    <path d="M18 14C17 3 31 3 30 14" fill="none" />
    <path d="M17 12h14v9c4 .500 6 2 7 4v16H10V25c1-2 3-3.5 7-4z" fill={SAGE} />
    <path d="M17 28h14v6c0 1.5-1 2.5-2.5 2.5h-9C18 36.5 17 35.5 17 34z" fill={PAPER} /><path d="M24 28v8.5M10 25l-4 3M38 25l4 3" />
  </>,
  chefHat: <>
    <path d="M13 28C5 27 5 15 13 15c1-8 11-9 13-5 6-4 14 1 12 7 5 4 2 11-3 11v12H13z" fill={PAPER} />
    <path d="M13 33h22v7H13z" fill={GOLD} /><path d="M20 28v-5M28 28v-5" />
  </>,
  cap: <>
    <path d="M8 29C7 17 15 10 24 10s16 7 15 19z" fill={GOLD} />
    <path d="M22 29h17c4 .500 6 3 5.5 5.5-8-2.5-16-2-23-1-6 .800-12-.500-13.5-4.5z" fill={ROSE} />
    <path d="M24 10c-4 4-6 11-5.5 19M24 10V8" />
  </>,
  vest: <>
    <path d="M16 7l8 15 8-15 5 3c-2 6-1 10 1 13v18H10V23c2-3 3-7 1-13z" fill={VIOLET} />
    <path d="M16 7l8 15 8-15" fill={PAPER} /><path d="M24 22v19M14 31h5M29 31h5" /><path d="M27 28h.01M27 34h.01" strokeWidth="2.6" />
  </>,
  tie: <>
    <path d="M22 14h4l5 20-7 8-7-8z" fill={ROSE} /><path d="M19 6h10l-3 8h-4z" fill={GOLD} />
    <path d="M20.5 22.5l6-3.5M18.5 31l10-6M21 38l8.5-5" strokeWidth="1.7" />
  </>,
  dress: <>
    <path d="M17 7c2 4 12 4 14 0l5 4-3.5 9L39 40c-9 3-21 3-30 0l6.5-20L12 11z" fill={VIOLET} /><path d="M15.5 20h17M20 26l-3 15M28 26l3 15" />
  </>,
  bag: <>
    <path d="M16 20C15 4 33 4 32 20" fill="none" /><path d="M10 17h28l3 24H7z" fill={SAND} /><path d="M18 27h12v7H18z" fill={PAPER} />
  </>,
  fabric: <>
    <path d="M13 9h21c4 0 6 3 6 6s-2 6-6 6v19H13z" fill={SKY} /><path d="M13 9a6 6 0 1 0 0 12h21a6 6 0 0 0 0-12z" fill={BLUE} />
    <circle cx="13" cy="15" r="2" fill={PAPER} /><path d="M19 28h9M19 34h9" stroke={PAPER} strokeWidth="2.4" />
  </>,
  /** Nothing in it yet, or a name that says no garment. */
  hanger: <>
    <path d="M24 17c0-4 5-3.5 5-7.5a5 5 0 0 0-10-.500" fill="none" /><path d="M24 17 5.5 32c-2.5 2-1 6 2 6h33c3 0 4.5-4 2-6z" fill={SAND} /><path d="M24 24.5 14 32h20z" fill={PAPER} />
  </>,

  // ── The rest of the work ──
  box: <>
    <path d="M24 6 41 14v19L24 42 7 33V14z" fill={SAND} /><path d="M24 6 41 14l-17 8.5L7 14z" fill="#f0dfc2" /><path d="M24 22.5V42" />
    <path d="M15.5 10 32.5 18.3v7l4-2v-7L19.5 8z" fill={GOLD} strokeWidth="1.6" />
  </>,
  truck: <>
    <path d="M3 12h26v22H3z" fill={GOLD} /><path d="M29 19h8l7 8v7H29z" fill={BLUE} /><path d="M33 23h3l4 5h-7z" fill={PAPER} strokeWidth="1.6" />
    <circle cx="12" cy="35.5" r="4.5" fill={PAPER} /><circle cx="35.5" cy="35.5" r="4.5" fill={PAPER} /><path d="M8 19h13M8 24h8" stroke={PAPER} strokeWidth="2.4" />
  </>,
  quote: <>
    <path d="M9 6h20l7 7v29H9z" fill={PAPER} /><path d="M29 6v7h7" fill={GOLD} /><path d="M15 19h13M15 25h9" />
    <path d="M40 21l4 4-13 14-6 2 2-6z" fill={GOLD} />
  </>,
  invoice: <>
    <path d="M9 6h26v36l-4.3-3-4.4 3-4.3-3-4.4 3-4.3-3L9 42z" fill={PAPER} /><path d="M9 6h26v8H9z" fill={VIOLET} /><path d="M15 21h13M15 27h7" />
    <circle cx="34.5" cy="31.5" r="8" fill={GOLD} /><path d="M31.5 31.5l2.3 2.3 4-4.3" />
  </>,
  building: <>
    <path d="M10 6h20v36H10z" fill={SAGE} /><path d="M30 18h10v24H30z" fill={PAPER} />
    <path d="M15 12h3.5v4H15zM21.5 12H25v4h-3.5zM15 20.5h3.5v4H15zM21.5 20.5H25v4h-3.5z" fill={PAPER} strokeWidth="1.6" /><path d="M17 42V32h6v10" fill={GOLD} /><path d="M35 24h.01M35 30h.01M35 36h.01" strokeWidth="2.8" />
  </>,
  sewing: <>
    <path d="M5 36h38v5H5z" fill={SAND} /><path d="M8 12h27c4 0 6 2 6 6v18H31V23H18v5H8z" fill={GOLD} />
    <path d="M13 28v6M10 12V8h6v4" /><circle cx="36" cy="22" r="2.5" fill={PAPER} /><path d="M22 17.5h6" stroke={PAPER} strokeWidth="2.4" />
  </>,
  money: <>
    <path d="M17 13h14c8 8 11 14 11 19 0 6-5 9-18 9S6 38 6 32c0-5 3-11 11-19z" fill={GOLD} /><path d="M16 6c3 2 5-1 8 1 3-2 5 1 8-1l-2 7H18z" fill={SAND} />
    <circle cx="24" cy="28" r="6.5" fill={PAPER} /><path d="M24 24.5v7M21.5 27l2.5-2.5 2.5 2.5" strokeWidth="1.7" />
  </>,
  cash: <>
    <path d="M9 9h34v20H9z" fill="#c9ead6" /><path d="M4 15h34v22H4z" fill={SAGE} /><circle cx="21" cy="26" r="5.5" fill={PAPER} /><path d="M9.5 21h.01M32.5 31h.01" strokeWidth="3" />
  </>,
  piggy: <>
    <path d="M12 17c3-5 9-7 14-6 3-3 6-3 8-2l-1 5c2 1.5 3.5 4 4 6h4v8h-4.5C35 31 33 33 31 34v6h-6v-4h-5v4h-6v-7c-7-4-7-11-2-16z" fill={ROSE} />
    <path d="M31 20h.01" strokeWidth="3" /><path d="M19 16h7M7 23c-3 0-4-2-3-4" /><circle cx="22" cy="5.5" r="3.5" fill={GOLD} />
  </>,
  tools: <>
    <path d="M17 16v-4c0-2 1-3 3-3h8c2 0 3 1 3 3v4" fill="none" /><path d="M5 16h38v23H5z" fill={SKY} /><path d="M5 16h38v9H5z" fill={BLUE} /><path d="M20 22h8v7h-8z" fill={GOLD} />
  </>,
  shop: <>
    <path d="M9 20h30v21H9z" fill={PAPER} /><path d="M8 7h32l4 11c0 3-2 5-5 5s-5-2-5-5c0 3-2 5-5 5s-5-2-5-5c0 3-2 5-5 5s-5-2-5-5c0 3-2 5-5 5s-5-2-5-5z" fill={ROSE} />
    <path d="M14 29h9v7h-9z" fill={SKY} /><path d="M28 41V29h7v12" fill={GOLD} />
  </>,
  // ── What's bought and paid for (Produksi and Operasional) ──
  embroidery: <>
    <path d="M42 42 31 30" strokeWidth="2.6" /><circle cx="22" cy="24" r="16" fill={GOLD} /><circle cx="22" cy="24" r="11" fill={PAPER} />
    <path d="M22 16.5l2.2 4.7 5.1.6-3.8 3.5 1 5-4.5-2.5-4.5 2.5 1-5-3.8-3.5 5.1-.6z" fill={ROSE} strokeWidth="1.6" /><path d="M19 4h6v6h-6z" fill={SAND} />
  </>,
  print: <>
    <path d="M5 17h38v25H5z" fill={SAND} /><path d="M10 22h28v15H10z" fill={PAPER} /><path d="M10 22h15v15H10z" fill={VIOLET} strokeWidth="1.6" />
    <path d="M21 5h8v17h-8z" fill={GOLD} /><path d="M18 21h14v6H18z" fill={BLUE} />
  </>,
  thread: <>
    <path d="M33 31c7 0 9 4 9 11" fill="none" /><path d="M15 12h18v24H15z" fill={ROSE} /><path d="M15 20l18-4M15 26l18-4M15 32l18-4" strokeWidth="1.7" />
    <path d="M11 6h26v6H11zM11 36h26v6H11z" fill={SAND} />
  </>,
  button: <>
    <circle cx="24" cy="24" r="18" fill={BLUE} /><circle cx="24" cy="24" r="11.5" fill={PAPER} />
    <path d="M20 20l8 8M28 20l-8 8" stroke={ROSE} strokeWidth="2.2" /><path d="M20 20h.01M28 20h.01M20 28h.01M28 28h.01" strokeWidth="4" />
  </>,
  zipper: <>
    <path d="M11 6h26v36H11z" fill={SAGE} /><path d="M24 6v12M24 32v10" strokeWidth="4.5" stroke={PAPER} /><path d="M24 7v36" strokeDasharray="1.5 3.5" strokeWidth="5" />
    <path d="M19 15h10l-1.5 9h-7z" fill={GOLD} /><path d="M22 24h4v9h-4z" fill={GOLD} />
  </>,
  tag: <>
    <path d="M26 6h16v16L22 42 6 26z" fill={GOLD} /><circle cx="35" cy="13" r="3" fill={PAPER} /><path d="M19 23l8 8M15 27l5 5" stroke={PAPER} strokeWidth="2.4" />
  </>,
  scissors: <>
    <path d="M17 31 33 6M31 31 15 6" strokeWidth="3.4" /><circle cx="13" cy="36" r="6" fill={ROSE} /><circle cx="35" cy="36" r="6" fill={ROSE} /><path d="M24 20h.01" strokeWidth="3" />
  </>,
  bulb: <>
    <path d="M24 5a13 13 0 0 0-8 23.3c1.6 1.3 2.5 3 2.5 4.7h11c0-1.7.9-3.4 2.5-4.7A13 13 0 0 0 24 5z" fill={GOLD} /><path d="M18.5 33h11v6h-11z" fill={PAPER} /><path d="M21 43h6" />
    <path d="M20 19l4 4 4-4M24 23v10" strokeWidth="1.7" />
  </>,
  drop: <>
    <path d="M24 5c8 10 13 16.5 13 23.5a13 13 0 0 1-26 0C11 21.5 16 15 24 5z" fill={SKY} /><path d="M17 29c0 4 3 7 7 7" stroke={PAPER} strokeWidth="2.6" />
  </>,
  wage: <>
    <path d="M11 5h26v25H11z" fill={SAGE} /><circle cx="24" cy="14" r="4.5" fill={PAPER} /><path d="M5 18l19 13 19-13v24H5z" fill={PAPER} /><path d="M5 42l14.5-14M43 42 28.5 28" />
  </>,
  key: <>
    <path d="M21 23 41 43M34 36l5.5-5.5M28.5 30.5l4-4" strokeWidth="4" /><circle cx="15" cy="17" r="11" fill={GOLD} /><circle cx="13" cy="15" r="3.5" fill={PAPER} />
  </>,
  meal: <>
    <path d="M30 5 24 17M37 7l-8 11" strokeWidth="2.4" /><path d="M9 24c1-7 7-10 15-10s14 3 15 10z" fill={PAPER} /><path d="M5 24h38c0 9-7 16-19 16S5 33 5 24z" fill={ROSE} /><path d="M17 40h14v3H17z" fill={SAND} />
  </>,
  phone: <>
    <path d="M14 4h20v40H14z" fill={PAPER} /><path d="M14 10h20v25H14z" fill={SKY} /><path d="M24 39.5h.01" strokeWidth="3" /><path d="M18.5 21c3-3.2 8-3.2 11 0M21.5 25c1.5-1.5 3.5-1.5 5 0" /><path d="M24 29h.01" strokeWidth="3" />
  </>,
  wrench: <>
    <path d="M39 9.5 32 16.5l-4.5-1-1-4.5 7-7a11 11 0 0 0-14 14L6 31.5a5.5 5.5 0 0 0 8 8L27.5 26a11 11 0 0 0 14-14z" fill={BLUE} transform="translate(1 2)" /><path d="M12 37h.01" strokeWidth="3" />
  </>,
  /** A day with nothing on it. */
  coffee: <>
    <path d="M8 19h27v12c0 6-4 10-10 10h-7C12 41 8 37 8 31z" fill={PAPER} /><path d="M8 19h27v6H8z" fill={GOLD} /><path d="M35 22h3c3 0 5 2 5 5s-2 6-5 6h-3" fill="none" /><path d="M16 13c-2-3 2-4 0-7M25 13c-2-3 2-4 0-7" fill="none" />
  </>,
} as const

export type PictureName = keyof typeof DRAWINGS

export function Picture({ name, size = 28, className = '' }: { name: PictureName; size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden focusable="false" data-picture={name} className={`shrink-0 ${className}`}
      fill="none" stroke={INK} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{DRAWINGS[name]}</svg>
  )
}
