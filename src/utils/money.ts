/** Rupiah as the screens show it: "Rp 1.250.000"; nothing is "—". */
export function formatRp(value: number | null | undefined) {
  if (value == null) return '—'
  return 'Rp ' + value.toLocaleString('id-ID')
}
