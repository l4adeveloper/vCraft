import { createFileRoute, redirect } from '@tanstack/react-router'

/** Đường dẫn tiếng Việt cho trang riêng của một hộ. */
export const Route = createFileRoute('/xuong_/$id')({
  beforeLoad: ({ params }) => {
    throw redirect({
      to: '/workshops/$id',
      params,
      replace: true,
      statusCode: 308,
    })
  },
})
