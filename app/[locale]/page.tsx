import { ThemeFilter } from '@/components/map/ThemeFilter'
import { MapViewDynamic } from '@/components/map/MapViewDynamic'

export default async function HomePage({
  params,
}: { params: Promise<{ locale: string }> }) {
  const { locale } = await params
  return (
    <main>
      <ThemeFilter />
      <MapViewDynamic locale={locale} />
    </main>
  )
}
