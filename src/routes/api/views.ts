import { createFileRoute } from '@tanstack/react-router'
import { isSameOrigin, readJson } from '#/server/http'
import { recordPageView } from '#/server/page-views'

export const Route = createFileRoute('/api/views')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!isSameOrigin(request)) return new Response(null, { status: 403 })
        const status = await recordPageView(await readJson(request))
        return new Response(null, {
          status,
          headers: { 'Cache-Control': 'no-store' },
        })
      },
    },
  },
})
