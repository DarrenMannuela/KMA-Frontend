import toast from 'react-hot-toast'
import { deliveryHooks } from './delivery'
import { orderHooks } from './order'
import { undoToast } from '@/utils/undoToast'

/** One day being changed: the date on a DO / Surat Jalan, the day an order
 *  was marked delivered (null: not marked), or its deadline (null: none). */
export interface DateMove {
  of: 'delivery' | 'order' | 'deadline'
  id: string
  from: string | null
  to: string | null
}

/** Saves days that change together (a DO, the Surat Jalan that rides along,
 *  the order's own mark) as one change with one Undo. `words` says what
 *  happened, for the save and, with `back`, for its undo. */
export function useDateMoves() {
  // One toast of its own for the lot, not "Delivery updated" for each.
  const delivery = deliveryHooks.useUpdate({ quiet: true })
  const order = orderHooks.useUpdate({ quiet: true })

  /** One after the other, stopping at the first that fails (its own error
   *  toast says why); what was saved before it stays saved. */
  const save = async (moves: DateMove[], back: boolean) => {
    const done: DateMove[] = []
    for (const m of moves) {
      const day = back ? m.from : m.to
      try {
        if (m.of === 'order') await order.mutateAsync({ id: m.id, body: { delivered_at: day } })
        else if (m.of === 'deadline') await order.mutateAsync({ id: m.id, body: { deadline: day } })
        else await delivery.mutateAsync({ id: m.id, body: { date: day! } })
      } catch { break }
      done.push(m)
    }
    return done
  }

  const apply = async (moves: DateMove[], words: (done: DateMove[], back: boolean) => string) => {
    const done = await save(moves, false)
    if (!done.length) return
    undoToast(words(done, false), async () => {
      const undone = await save(done, true)
      if (undone.length) toast.success(words(undone, true))
      // A second change to the same record takes the place of the first's toast.
    }, `dates:${moves[0].id}`)
  }

  return { apply, saving: delivery.isPending || order.isPending }
}
