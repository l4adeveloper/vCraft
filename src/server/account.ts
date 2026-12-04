import { createServerFn } from '@tanstack/react-start'
import { setResponseHeader } from '@tanstack/react-start/server'
import { currentAccount } from './auth'
import { getBuyerDrafts, getBuyerQuotes } from './quotes'

export const getCurrentAccount = createServerFn().handler(async () => {
  setResponseHeader('Cache-Control', 'private, no-store')
  return await currentAccount()
})

export const getBuyerDashboard = createServerFn().handler(async () => {
  setResponseHeader('Cache-Control', 'private, no-store')
  const account = await currentAccount()
  const customer = account?.role === 'customer'
  const [quotes, drafts] = customer
    ? await Promise.all([
        getBuyerQuotes(account.email),
        getBuyerDrafts(account.email),
      ])
    : [[], []]
  return { account, quotes, drafts }
})
