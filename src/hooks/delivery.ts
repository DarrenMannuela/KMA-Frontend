import { useMemo } from 'react'
import { deliveryApi, deliveryItemApi, deliveryPhotoApi } from '@/api'
import type { DeliveryPhoto } from '@/types'
import { makeCrudHooks } from './crud'

export const deliveryHooks     = makeCrudHooks('delivery',       deliveryApi,      'Delivery')
export const deliveryItemHooks = makeCrudHooks('delivery-orders', deliveryItemApi, 'Delivery item')
export const deliveryPhotoHooks = makeCrudHooks('delivery-photos', deliveryPhotoApi, 'Photo')

/** Every delivery's photos, oldest first, by its number. */
export function useDeliveryPhotos(): Map<string, DeliveryPhoto[]> {
  const { data } = deliveryPhotoHooks.useList()
  return useMemo(() => {
    const m = new Map<string, DeliveryPhoto[]>()
    for (const p of data ?? []) m.set(p.delivery_id, [...(m.get(p.delivery_id) ?? []), p])
    return m
  }, [data])
}
