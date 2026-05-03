export default async function SpotPage({
  params,
}: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return <main className="p-8"><h1 className="text-xl">Spot {id}</h1></main>
}
