import { createServerFn } from '@tanstack/react-start'
import { setResponseHeader } from '@tanstack/react-start/server'
import {
  getArtisanBatches,
  getArtisanProducts,
  getPublicArtisanProduct,
  getPublicArtisanProducts,
  getPublicBatch,
  getPublicWorkshopLocations,
  getWorkshopProfile,
} from './artisan-store'
import { currentAccount } from './auth'
import { getArtisanInvitations, getArtisanQuotes } from './quotes'

export const getArtisanDashboard = createServerFn().handler(async () => {
  setResponseHeader('Cache-Control', 'private, no-store')
  const account = await currentAccount()
  if (account?.role !== 'artisan') return { role: account?.role ?? null }
  if (account.artisanStatus !== 'approved')
    return {
      role: 'artisan' as const,
      account,
      profile: null,
      products: [],
      batches: [],
      quotes: [],
      invitations: [],
    }
  const [profile, invitations] = await Promise.all([
    getWorkshopProfile(account.email),
    getArtisanInvitations(account.email),
  ])
  const [products, batches, quotes] = profile
    ? await Promise.all([
        getArtisanProducts(profile.id),
        getArtisanBatches(profile.id),
        getArtisanQuotes(profile.id),
      ])
    : [[], [], []]
  return {
    role: 'artisan' as const,
    account,
    profile,
    products,
    batches,
    quotes,
    invitations,
  }
})

export const listPublishedProducts = createServerFn()
  .validator((id: string | undefined) =>
    id === undefined || typeof id === 'string' ? id : '',
  )
  .handler(({ data }) => getPublicArtisanProducts(data))

export const listPublicWorkshopLocations = createServerFn().handler(
  async () => {
    setResponseHeader('Cache-Control', 'no-store')
    return getPublicWorkshopLocations()
  },
)

export const readPublishedProduct = createServerFn()
  .validator((id: string) => (typeof id === 'string' ? id : ''))
  .handler(({ data }) => getPublicArtisanProduct(data))

/** Trang truy xuất nguồn gốc mở từ mã QR của lô. */
export const readPublicBatch = createServerFn()
  .validator((code: string) => (typeof code === 'string' ? code : ''))
  .handler(({ data }) => getPublicBatch(data))
