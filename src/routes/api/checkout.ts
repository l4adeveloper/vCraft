import { createFileRoute } from '@tanstack/react-router'
import { currentAccount } from '#/server/auth'
import { isSameOrigin, readJson, record, reply } from '#/server/http'
import { placeCheckout, previewCart } from '#/server/retail-checkout'

export const Route = createFileRoute('/api/checkout')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!isSameOrigin(request)) return reply({}, 403)
        const input = await readJson(request)
        if (!record(input)) return reply({}, 400)
        if (input.action === 'preview') {
          const result = await previewCart(input.items)
          return reply(result.body, result.status)
        }
        const account = await currentAccount()
        if (!account) return reply({}, 401)
        if (account.role !== 'customer') return reply({}, 403)
        if (input.action !== 'place') return reply({}, 400)
        const result = await placeCheckout(account.email, input)
        return reply(result.body ?? {}, result.status)
      },
    },
  },
})
