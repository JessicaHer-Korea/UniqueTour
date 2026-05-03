'use client'
import dynamic from 'next/dynamic'

const MapViewClient = dynamic(
  () => import('@/components/map/MapView').then((m) => m.MapView),
  {
    ssr: false,
    loading: () => (
      <div className="h-[calc(100vh-7rem)] grid place-items-center text-neutral-500">
        Loading map…
      </div>
    ),
  },
)

export function MapViewDynamic({ locale }: { locale: string }) {
  return <MapViewClient locale={locale} />
}
