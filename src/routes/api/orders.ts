import { createFileRoute } from '@tanstack/react-router'
import { currentAccount } from '#/server/auth'
import { isSameOrigin, readJson, record, reply } from '#/server/http'
import {
  actOnRetailOrder,
  cancelRetailOrder,
  placeRetailOrder,
} from '#/server/retail-orders'

/** Đơn mua lẻ: khách đặt và hủy; xưởng xác nhận, cập nhật và giao. */
export const Route = createFileRoute('/api/orders')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!isSameOrigin(request)) return reply({}, 403)
        const account = await currentAccount()
        if (!account) return reply({}, 401)
        const input = await readJson(request)
        if (!record(input)) return reply({}, 400)

        // Buying is available to every signed-in role. Seller actions still
        // require an approved artisan and are scoped to their own workshop.
        if (input.action === 'place') {
          const result = await placeRetailOrder(account.email, input)
          return reply(result.body ?? {}, result.status)
        }
        if (input.action === 'cancel')
          return reply({}, await cancelRetailOrder(account.email, input.id))
        if (account.role === 'artisan' && account.artisanStatus === 'approved')
          return reply({}, await actOnRetailOrder(account.email, input))
        return reply({}, 403)
      },
    },
  },
})
