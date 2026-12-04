import { createFileRoute } from '@tanstack/react-router'
import { currentAccount, currentAdmin } from '#/server/auth'
import { isSameOrigin, readJson, record, reply } from '#/server/http'
import { createQuote, saveQuoteDraft, updateQuote } from '#/server/quotes'

export const Route = createFileRoute('/api/quotes')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!isSameOrigin(request)) return reply({}, 403)
        const account = await currentAccount()
        if (!account) return reply({}, 401)
        if (account.role !== 'customer') return reply({}, 403)
        const body = await readJson(request)
        // `send: false` chỉ lưu bản nháp; mặc định là gửi yêu cầu đến xưởng.
        if (record(body) && body.send === false) {
          const draft = await saveQuoteDraft(body, account.email)
          return typeof draft === 'number'
            ? reply({}, draft)
            : reply(draft, 200)
        }
        const result = await createQuote(body, account.email)
        if (result === 'no-artisans') return reply({ error: result }, 422)
        return result ? reply(result, 201) : reply({}, 400)
      },
      PATCH: async ({ request }) => {
        if (!isSameOrigin(request)) return reply({}, 403)
        if (!(await currentAdmin())) return reply({}, 401)
        const result = await updateQuote(await readJson(request))
        return reply({ ok: result === 200 }, result)
      },
    },
  },
})
