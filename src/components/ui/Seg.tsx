/** Two or three ways of looking at one thing, side by side: the picked one
 *  raised. The width of its row on a phone, its own on a computer. */
export function Seg<T extends string>({ value, options, onChange, className = '' }: {
  value: T
  options: readonly (readonly [T, string])[]
  onChange: (v: T) => void
  className?: string
}) {
  return (
    <div className={`flex w-full sm:w-auto sm:inline-flex seg ${className}`}>
      {options.map(([k, label]) => (
        <button key={k} type="button" aria-pressed={value === k} onClick={() => onChange(k)}
          className={`tap flex-1 sm:flex-none justify-center whitespace-nowrap px-2.5 py-1 text-xs font-medium rounded-md ${value === k ? 'bg-white text-navy-900 shadow-sm dark:bg-navy-900 dark:text-slate-50' : 'text-slate-600 dark:text-slate-400'}`}>{label}</button>
      ))}
    </div>
  )
}
