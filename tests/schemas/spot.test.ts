import { describe, it, expect } from 'vitest'
import { ApiSpot, ApiSpotsList } from '@/lib/api/schemas/spot'

describe('ApiSpot', () => {
  const valid = {
    id: '7f1f1d86-1c6f-4d0e-8d0d-7f1f1d861c6f',
    nameEn: 'Hallasan',
    nameKo: '한라산',
    region: 'jeju-si',
    lng: 126.5312,
    lat: 33.3617,
    themes: ['nature', 'hiking'],
  }

  it('parses a valid spot', () => {
    const parsed = ApiSpot.parse(valid)
    expect(parsed.themes).toContain('hiking')
  })

  it('rejects an unknown theme', () => {
    expect(() => ApiSpot.parse({ ...valid, themes: ['shopping'] })).toThrow()
  })

  it('rejects out-of-range lng/lat', () => {
    expect(() => ApiSpot.parse({ ...valid, lng: 200 })).toThrow()
    expect(() => ApiSpot.parse({ ...valid, lat: 100 })).toThrow()
  })

  it('rejects bad region', () => {
    expect(() => ApiSpot.parse({ ...valid, region: 'busan' })).toThrow()
  })

  it('ApiSpotsList parses an array', () => {
    expect(ApiSpotsList.parse({ items: [valid] }).items).toHaveLength(1)
  })
})
