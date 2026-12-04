import { createFileRoute } from '@tanstack/react-router'
import { readUploadedImage } from '#/server/uploads'

/** Phục vụ ảnh đã tải lên. Mỗi tệp không bao giờ đổi nội dung nên được cache một năm. */
export const Route = createFileRoute('/images/$id/$file')({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const data = await readUploadedImage(params.id, params.file)
        if (!data) return new Response('Not found', { status: 404 })
        return new Response(new Uint8Array(data), {
          headers: {
            'Content-Type': 'image/webp',
            'Content-Length': String(data.length),
            'Cache-Control': 'public, max-age=31536000, immutable',
            'X-Content-Type-Options': 'nosniff',
          },
        })
      },
    },
  },
})
