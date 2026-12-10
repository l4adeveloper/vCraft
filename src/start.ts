import {
  createCsrfMiddleware,
  createMiddleware,
  createStart,
} from '@tanstack/react-start'
import { isSameOrigin } from '#/server/http'
import { withSecurityHeaders } from '#/server/security-headers'

const csrf = createCsrfMiddleware({
  filter: ({ handlerType }) => handlerType === 'serverFn',
  origin: (origin, { request }) => isSameOrigin(request, origin),
})

/** Thêm header bảo mật vào mọi phản hồi của máy chủ. */
const securityHeaders = createMiddleware().server(async ({ next, request }) => {
  const result = await next()
  return { ...result, response: withSecurityHeaders(result.response, request) }
})

export const startInstance = createStart(() => ({
  requestMiddleware: [securityHeaders, csrf],
}))
