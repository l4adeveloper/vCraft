import { createFileRoute } from '@tanstack/react-router'
import { saveAccountSettings } from '#/server/account-settings'
import {
  saveArtisanProduct,
  saveProductionBatch,
  saveQuoteReply,
  saveWorkshopProfile,
} from '#/server/artisan-store'
import { currentAccount } from '#/server/auth'
import { isSameOrigin, readJson, record, reply } from '#/server/http'
import { searchWorkshopLocations } from '#/server/workshop-location'

export const Route = createFileRoute('/api/artisan')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!isSameOrigin(request)) return reply({}, 403)
        const account = await currentAccount()
        if (!account) return reply({}, 401)
        if (account.role !== 'artisan') return reply({}, 403)
        const input = await readJson(request)
        if (!record(input)) return reply({}, 400)

        const { action, data } = input
        if (action === 'account' || action === 'account-password')
          return saveAccountSettings(
            { email: account.email, role: account.role },
            action,
            data,
          )

        if (account.artisanStatus !== 'approved') return reply({}, 403)
        switch (action) {
          case 'profile':
            return reply({}, await saveWorkshopProfile(account.email, data))
          case 'search-location':
            return searchWorkshopLocations(data)
          case 'batch':
            return reply({}, await saveProductionBatch(account.email, data))
          case 'product':
            return reply({}, await saveArtisanProduct(account.email, data))
          case 'quote':
            return reply({}, await saveQuoteReply(account.email, data))
          default:
            return reply({}, 400)
        }
      },
    },
  },
})
