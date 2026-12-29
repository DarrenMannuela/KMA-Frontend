import { reminderApi } from '@/api'
import { makeCrudHooks } from './crud'

export const reminderHooks = makeCrudHooks('reminders', reminderApi, 'Reminder')
