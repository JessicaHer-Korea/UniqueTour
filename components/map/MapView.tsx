// components/map/MapView.tsx
'use client'
import 'maplibre-gl/dist/maplibre-gl.css'
import maplibregl from 'maplibre-gl'
import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { useTranslations } from 'next-intl'
import Link from 'next/link'
import { VISIBLE_THEME_KEYS } from '@/lib/themes/keys'
import { THEME_PALETTE } from '@/lib/themes/palette'
import { ApiSpotsList, type ApiSpot } from '@/lib/api/schemas/spot'

const JEJU_CENTER: [number, number] = [126.5312, 33.4996]
const TILE_STYLE = 'https://tiles.openfreemap.org/styles/liberty'

export function MapView({ locale }: { locale: string }) {
  const t = useTranslations('map')
  const params = useSearchParams()
  const themes = params.getAll('theme')
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<maplibregl.Map | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [spots, setSpots] = useState<ApiSpot[]>([])

  // 1) Fetch spots
  useEffect(() => {
    const url = new URL('/api/spots', window.location.origin)
    url.searchParams.set('lng', String(JEJU_CENTER[0]))
    url.searchParams.set('lat', String(JEJU_CENTER[1]))
    url.searchParams.set('radius', '80000')
    themes.forEach((t) => url.searchParams.append('theme', t))
    fetch(url)
      .then(async (r) => ApiSpotsList.parse(await r.json()))
      .then((p) => setSpots(p.items))
      .catch((e) => setError(String(e)))
  }, [themes.join('|')])

  // 2) Init map once
  useEffect(() => {
    if (!containerRef.current) return
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: TILE_STYLE,
      center: JEJU_CENTER,
      zoom: 9,
    })
    map.addControl(new maplibregl.NavigationControl(), 'top-right')
    map.on('error', (e) => {
      // Tile-load failures bubble through here. Only flip to fallback for
      // hard style-load failures so transient tile errors don't kill the UI.
      if ((e as { error?: { status?: number } }).error?.status === 404) setError('LOAD_FAILED')
    })
    mapRef.current = map
    return () => { map.remove(); mapRef.current = null }
  }, [])

  // 3) Update source when spots change
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const apply = () => {
      const fc = {
        type: 'FeatureCollection' as const,
        features: spots.map((s) => ({
          type: 'Feature' as const,
          geometry: { type: 'Point' as const, coordinates: [s.lng, s.lat] },
          properties: { id: s.id, nameEn: s.nameEn, themes: s.themes.join(',') },
        })),
      }
      const src = map.getSource('spots') as maplibregl.GeoJSONSource | undefined
      if (src) {
        src.setData(fc)
      } else {
        map.addSource('spots', {
          type: 'geojson', data: fc,
          cluster: true, clusterRadius: 50, clusterMaxZoom: 13,
        })
        map.addLayer({
          id: 'clusters', type: 'circle', source: 'spots',
          filter: ['has', 'point_count'],
          paint: { 'circle-color': '#262626', 'circle-radius': 18, 'circle-opacity': 0.85 },
        })
        map.addLayer({
          id: 'cluster-count', type: 'symbol', source: 'spots',
          filter: ['has', 'point_count'],
          layout: { 'text-field': ['get', 'point_count_abbreviated'], 'text-size': 12 },
          paint: { 'text-color': '#fff' },
        })
        for (const k of VISIBLE_THEME_KEYS) {
          map.addLayer({
            id: `unclustered-${k}`, type: 'circle', source: 'spots',
            filter: ['all',
              ['!', ['has', 'point_count']],
              ['in', k as string, ['get', 'themes']],
            ],
            paint: { 'circle-color': THEME_PALETTE[k], 'circle-radius': 8, 'circle-stroke-color': '#fff', 'circle-stroke-width': 2 },
          })
          map.on('click', `unclustered-${k}`, (e) => {
            const f = e.features?.[0]
            if (!f) return
            const id = (f.properties as { id?: string }).id
            const name = (f.properties as { nameEn?: string }).nameEn ?? ''
            const node = document.createElement('a')
            node.href = `/${locale}/spot/${id}`
            node.style.fontWeight = '600'
            node.textContent = name
            new maplibregl.Popup({ closeButton: true })
              .setLngLat((f.geometry as GeoJSON.Point).coordinates as [number, number])
              .setDOMContent(node)
              .addTo(map)
          })
        }
      }
    }
    if (map.isStyleLoaded()) apply()
    else map.once('load', apply)
  }, [spots, locale])

  if (error) {
    return (
      <div className="p-4 text-sm">
        <div className="mb-2 text-amber-700">{t('loadFailed')}</div>
        <Link href={`/${locale}/list`} className="underline">{t('openList')}</Link>
      </div>
    )
  }
  return <div ref={containerRef} className="h-[calc(100vh-7rem)] w-full" />
}
