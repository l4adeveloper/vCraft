import { createFileRoute } from '@tanstack/react-router'
import { currentAccount } from '#/server/auth'
import { isSameOrigin, readJson, record, reply } from '#/server/http'
import { actOnQuotation } from '#/server/quotation-actions'

export const Route = createFileRoute('/api/quotation')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!isSameOrigin(request)) return reply({}, 403)
        const account = await currentAccount()
        if (!account) return reply({}, 401)
        const input = await readJson(request)
        if (!record(input)) return reply({}, 400)
        if (
          input.action === 'choose' ||
          input.action === 'delete' ||
          input.action === 'accept-allocation'
        )
          return reply(
            {},
            await actOnQuotation(
              { role: 'customer', email: account.email },
              input,
            ),
          )
        if (account.role === 'artisan' && account.artisanStatus === 'approved')
          return reply(
            {},
            await actOnQuotation(
              { role: 'artisan', email: account.email },
              input,
            ),
          )
        return reply({}, 403)
      },
    },
  },
})
