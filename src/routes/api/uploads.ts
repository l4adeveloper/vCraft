import { createFileRoute } from '@tanstack/react-router'
import { MAX_UPLOAD_BYTES } from '#/lib/images'
import { currentAccount } from '#/server/auth'
import { isSameOrigin, reply } from '#/server/http'
import { saveUploadedImage } from '#/server/uploads'

/** Nhận một ảnh mỗi yêu cầu (trường "file") để trình duyệt báo tiến độ từng ảnh. */
export const Route = createFileRoute('/api/uploads')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!isSameOrigin(request)) return reply({}, 403)
        const account = await currentAccount()
        if (!account) return reply({}, 401)
        if (account.role !== 'artisan' || account.artisanStatus !== 'approved')
          return reply({}, 403)

        // Từ chối sớm theo Content-Length để không đọc cả thân yêu cầu quá lớn.
        const length = Number(request.headers.get('content-length') ?? 0)
        if (length > MAX_UPLOAD_BYTES + 64 * 1024) return reply({}, 413)
        if (
          !request.headers
            .get('content-type')
            ?.toLowerCase()
            .startsWith('multipart/form-data')
        )
          return reply({}, 415)

        let form: FormData
        try {
          form = await request.formData()
        } catch {
          return reply({}, 400)
        }
        const file = form.get('file')
        if (!(file instanceof File)) return reply({}, 400)

        const result = await saveUploadedImage(account.email, file)
        return result.status === 200
          ? reply({
              url: result.url,
              thumbUrl: result.thumbUrl,
              width: result.width,
              height: result.height,
            })
          : reply({}, result.status)
      },
    },
  },
})
