import { createFileRoute } from '@tanstack/react-router'
import { currentAccount } from '#/server/auth'
import { isSameOrigin, reply } from '#/server/http'
import { getNotifications, markNotificationsRead } from '#/server/notifications'

export const Route = createFileRoute('/api/notifications')({
  server: {
    handlers: {
      GET: async () => {
        const account = await currentAccount()
        if (!account) return reply({}, 401)
        return reply(await getNotifications(account.email))
      },
      /** Đánh dấu mọi thông báo đã đọc. */
      POST: async ({ request }) => {
        if (!isSameOrigin(request)) return reply({}, 403)
        const account = await currentAccount()
        if (!account) return reply({}, 401)
        await markNotificationsRead(account.email)
        return reply({ ok: true })
      },
    },
  },
})
