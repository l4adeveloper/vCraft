import { createServerFn } from '@tanstack/react-start'
import { setResponseHeader } from '@tanstack/react-start/server'
import { currentAccount } from './auth'
import { getBuyerDrafts, getBuyerQuotes } from './quotes'
import { getBuyerRetailOrders } from './retail-orders'

export const getCurrentAccount = createServerFn().handler(async () => {
  setResponseHeader('Cache-Control', 'private, no-store')
  return await currentAccount()
})

export const getBuyerDashboard = createServerFn().handler(async () => {
  setResponseHeader('Cache-Control', 'private, no-store')
  const account = await currentAccount()
  const customer = account?.role === 'customer'
  const [quotes, drafts, orders] = customer
    ? await Promise.all([
        getBuyerQuotes(account.email),
        getBuyerDrafts(account.email),
        getBuyerRetailOrders(account.email),
      ])
    : [[], [], []]
  return { account, quotes, drafts, orders }
})
