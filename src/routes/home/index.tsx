import { createFileRoute } from '@tanstack/react-router'
import { CustomOrder } from '#/components/home/CustomOrder'
import { Exhibition } from '#/components/home/Exhibition'
import { Hero } from '#/components/home/Hero'
import { Keepers } from '#/components/home/Keepers'
import { VillageNumbers } from '#/components/home/VillageNumbers'
import { VillageMap } from '#/components/home/VillageMap'
import { VillageStory } from '#/components/home/VillageStory'
import { readHomeShowcase } from '#/server/home'
import './styles.css'

export const Route = createFileRoute('/home/')({
  loader: () => readHomeShowcase(),
  component: Home,
})

function Home() {
  const { products, workshops, locations, counts, latestBatch } =
    Route.useLoaderData()
  return (
    <>
      <Hero />
      <VillageNumbers counts={counts} latestBatch={latestBatch} />
      <VillageStory latestBatch={latestBatch} />
      <Exhibition products={products} total={counts.products} />
      <Keepers workshops={workshops} total={counts.workshops} />
      <VillageMap workshops={locations} />
      <CustomOrder />
    </>
  )
}
