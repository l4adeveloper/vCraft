import { createFileRoute } from '@tanstack/react-router'
import { ARTISAN_STATUSES } from '#/lib/account'
import { reviewArtisan } from '#/server/moderation'
import {
  audit,
  createAdminAccount,
  manageAccount,
} from '#/server/account-admin'
import {
  changeAccountPassword,
  currentAdmin,
  isCurrentPassword,
  isNewPassword,
} from '#/server/auth'
import { saveNotice } from '#/server/community-store'
import { moderate } from '#/server/content-moderation'
import { saveCatalog } from '#/server/catalog'
import { database } from '#/server/db'
import { proposeAllocation } from '#/server/quote-allocations'
import { cleanText, isSameOrigin, readJson, record, reply } from '#/server/http'

export const Route = createFileRoute('/api/admin')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!isSameOrigin(request)) return reply({}, 403)
        const admin = await currentAdmin()
        if (!admin) return reply({}, 403)
        const input = await readJson(request)
        if (!record(input)) return reply({}, 400)
        const data = record(input.data) ? input.data : {}

        switch (input.action) {
          case 'allocate-quote':
            return reply({}, await proposeAllocation(admin.email, input.data))
          case 'review-artisan': {
            const status = await reviewArtisan(input.data)
            if (status === 200 && typeof data.status === 'string')
              await audit(
                database(),
                admin.email,
                'review-artisan',
                cleanText(data.email, 1, 254),
                ARTISAN_STATUSES[data.status as keyof typeof ARTISAN_STATUSES],
              )
            return reply({}, status)
          }
          case 'save-notice': {
            const status = await saveNotice(input.data)
            if (status === 200)
              await audit(
                database(),
                admin.email,
                'save-notice',
                cleanText(data.title, 1, 160),
                data.published === true ? 'Công bố' : 'Bản nháp',
              )
            return reply({}, status)
          }
          case 'manage-account': {
            const result = await manageAccount(admin.email, input.data)
            return reply(result.body ?? {}, result.status)
          }
          case 'change-password': {
            const { currentPassword, newPassword } = data
            if (
              !isCurrentPassword(currentPassword) ||
              !isNewPassword(newPassword)
            )
              return reply({}, 400)

            const result = await changeAccountPassword(
              admin.email,
              'admin',
              currentPassword,
              newPassword,
            )
            const status = {
              changed: 200,
              'incorrect-password': 401,
              forbidden: 403,
              conflict: 409,
              limited: 429,
            }[result]
            return reply({}, status)
          }
          case 'save-settings':
            return reply({}, await saveCatalog(admin.email, input.data))
          case 'moderate':
            return reply({}, await moderate(admin.email, input.data))
          case 'create-admin': {
            const result = await createAdminAccount(admin.email, input.data)
            return reply(result.body ?? {}, result.status)
          }
          default:
            return reply({}, 400)
        }
      },
    },
  },
})
