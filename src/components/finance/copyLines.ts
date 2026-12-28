import i18n from '@/i18n/config'
import type { SheetSpec } from '@/utils/xlsx'

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
// A tab or a line break inside a cell would start another one.
const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim()

/** Lines on the clipboard the way Excel and Google Sheets take them: one row
 *  per line, a column per field. Two forms go along. Sheets read the table,
 *  where text is marked as text (a name that starts with "-" or "=" was read
 *  as a formula); the plain one is for chats, and for pasting back in here. */
export function putLinesOnClipboard(data: DataTransfer, sheet: SheetSpec) {
  // Quantities as this language writes them: with a dot, an Indonesian Excel
  // reads 2.5 as the 2nd of May.
  const decimal = i18n.language?.startsWith('en') ? '.' : ','
  const text = (v: unknown) => (typeof v === 'number' ? String(v).replace('.', decimal) : oneLine(String(v ?? '')))
  data.setData('text/plain', sheet.rows.map(row => row.map(text).join('\t')).join('\n'))
  data.setData('text/html', `<table>${sheet.rows.map(row => `<tr>${row.map((v, i) =>
    typeof v === 'number' || sheet.columns[i]?.kind === 'date'
      ? `<td>${escapeHtml(text(v))}</td>`
      : `<td style="mso-number-format:'\\@'">${escapeHtml(text(v))}</td>`).join('')}</tr>`).join('')}</table>`)
}
