import { z } from 'zod'
import { THEME_KEYS } from '@/lib/themes/keys'

export const ApiSpot = z.object({
  id: z.string().uuid(),
  nameEn: z.string().min(1),
  nameKo: z.string().min(1),
  region: z.enum(['jeju-si', 'seogwipo']),
  lng: z.number().min(-180).max(180),
  lat: z.number().min(-90).max(90),
  themes: z.array(z.enum([...THEME_KEYS] as [string, ...string[]])).default([]),
})
export type ApiSpot = z.infer<typeof ApiSpot>

export const ApiSpotsList = z.object({
  items: z.array(ApiSpot),
})
export type ApiSpotsList = z.infer<typeof ApiSpotsList>
