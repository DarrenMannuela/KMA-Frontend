/** The coloured tiles of the phone's screens: a colour of its own for each kind
 *  of thing, so it's found by eye. Red for what's late. */
export const TILE_LOOK = {
  red:    { tile: 'bg-red-600 text-white active:bg-red-700 dark:bg-red-700 dark:active:bg-red-600', icon: 'bg-white/20 text-white' },
  rose:   { tile: 'bg-red-100 text-red-900 active:bg-red-200 dark:bg-red-500/20 dark:text-red-100 dark:active:bg-red-500/30', icon: 'bg-red-600 text-white' },
  gold:   { tile: 'bg-[#fde7ad] text-navy-900 active:bg-[#fbdc8d] dark:bg-gold-500/20 dark:text-gold-50 dark:active:bg-gold-500/30', icon: 'bg-gold-500 text-navy-950' },
  navy:   { tile: 'bg-[#dbe1f6] text-navy-900 active:bg-[#ccd4f0] dark:bg-navy-500/30 dark:text-slate-50 dark:active:bg-navy-500/40', icon: 'bg-navy-500 text-white' },
  violet: { tile: 'bg-[#e9dff7] text-navy-900 active:bg-[#ddcff2] dark:bg-violet-500/20 dark:text-slate-50 dark:active:bg-violet-500/30', icon: 'bg-violet-600 text-white' },
  sage:   { tile: 'bg-[#d8ecdf] text-navy-900 active:bg-[#c8e3d2] dark:bg-emerald-500/20 dark:text-slate-50 dark:active:bg-emerald-500/30', icon: 'bg-emerald-700 text-white' },
  sky:    { tile: 'bg-[#d5ebf5] text-navy-900 active:bg-[#c3e2f1] dark:bg-sky-500/20 dark:text-slate-50 dark:active:bg-sky-500/30', icon: 'bg-sky-700 text-white' },
  sand:   { tile: 'bg-[#ebe3d6] text-navy-900 active:bg-[#dfd4c2] dark:bg-stone-400/20 dark:text-slate-50 dark:active:bg-stone-400/30', icon: 'bg-stone-600 text-white' },
} as const
export type TileLook = keyof typeof TILE_LOOK

export const TILE_SHAPE = 'rounded-3xl p-4 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-navy-500 focus-visible:ring-offset-2 dark:focus-visible:ring-gold-400 dark:focus-visible:ring-offset-navy-950'

/** The full colour, for a small sign or a band. */
export const SOLID: Record<TileLook, string> = {
  red: 'bg-red-600 text-white', rose: TILE_LOOK.rose.icon, gold: TILE_LOOK.gold.icon, navy: TILE_LOOK.navy.icon,
  violet: TILE_LOOK.violet.icon, sage: TILE_LOOK.sage.icon, sky: TILE_LOOK.sky.icon, sand: TILE_LOOK.sand.icon,
}

/** Behind a picture (see pictures.tsx): the same colours, light in dark mode
 *  too, since the drawings have a navy outline. */
export const PICTURE_GROUND: Record<TileLook, string> = {
  red:    'bg-[#ffd0d0] dark:bg-[#e6b4b4]',
  rose:   'bg-[#fee2e2] dark:bg-[#e6c4c4]',
  gold:   'bg-[#fde7ad] dark:bg-[#e6cf94]',
  navy:   'bg-[#dbe1f6] dark:bg-[#bfc8e6]',
  violet: 'bg-[#e9dff7] dark:bg-[#cdc0e4]',
  sage:   'bg-[#d8ecdf] dark:bg-[#b9d5c4]',
  sky:    'bg-[#d5ebf5] dark:bg-[#b4d3e1]',
  sand:   'bg-[#ebe3d6] dark:bg-[#cfc5b4]',
}
