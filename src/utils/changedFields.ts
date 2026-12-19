/** The fields of `next` whose values differ from `before`'s. An edit sends
 *  only these, so it doesn't put back the values the form opened with over
 *  what someone else saved meanwhile (the servers write only the fields a
 *  PATCH sends). Values compare as JSON, so null and '' stay different. */
export function changedFields<T extends object>(next: T, before: Partial<Record<keyof T, unknown>>): Partial<T> {
  return Object.fromEntries(
    Object.entries(next).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(before[k as keyof T])),
  ) as Partial<T>
}
