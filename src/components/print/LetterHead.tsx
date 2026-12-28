import type { PrintLayout } from '@/utils/printLayout'

/** The letterhead of a DO, SJ, SPK or quotation: the logo where the layout
 *  puts it (left or right of the name, centred above it, or none), the
 *  company name and the document's title. */
export function LetterHead({ layout, title, extra, marginBottom }: { layout: PrintLayout; title: string; extra?: React.ReactNode; marginBottom: string }) {
  const logo = <img src="/Logo.png" alt="KMA Logo" style={{ width: `${layout.logoSize}px`, height: 'auto', flexShrink: 0, display: 'block' }} />
  const text = (
    <div style={{ textAlign: 'center', flex: 1 }}>
      <div style={{ fontWeight: 'bold', fontSize: `${layout.companySize}px`, letterSpacing: '1px' }}>KREASI MAKMUR ABADI</div>
      <div style={{ fontWeight: 'bold', fontSize: `${layout.titleSize}px`, marginTop: '2px' }}>{title}</div>
      {extra}
    </div>
  )
  const pos = layout.logoPosition
  return (
    <div style={{ display: 'flex', flexDirection: pos === 'center' ? 'column' : 'row', alignItems: 'center', gap: `${Math.round((pos === 'center' ? 6 : 16) * layout.spacing)}px`, marginBottom }}>
      {(pos === 'left' || pos === 'center') && logo}
      {text}
      {pos === 'right' && logo}
    </div>
  )
}

/** "LABEL : value", the labels in one column (--field-label sets its width). */
export function Field({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ display: 'flex' }}>
      <span style={{ width: 'var(--field-label, 105px)', flexShrink: 0, fontWeight: 'bold' }}>{label}</span>
      <span>: {value}</span>
    </div>
  )
}
