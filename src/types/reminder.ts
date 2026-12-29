// ─── Matches dto/Reminder.go ─────────────────────────────────────────────────
/** Something to follow up, written down by hand and shared by everyone. */
export interface Reminder {
  id: number
  text: string
  /** A plain day ("2026-12-31"), or null for no day in particular. */
  due: string | null
  order_id: string | null
  created_at: string
  created_by: string
  /** Set when it's ticked off, with who did. */
  done_at: string | null
  done_by: string
}

export interface CreateReminderRequest {
  text: string
  due: string | null
  order_id: string | null
}

/** Only what's sent is changed; `done` ticks it off or puts it back. */
export type UpdateReminderRequest = Partial<CreateReminderRequest> & { done?: boolean }
