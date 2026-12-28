/** The coloured tiles of the phone's dashboard and Finance: a colour of its
 *  own for each kind of thing, so it's found by eye. Red for what's late. */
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
