import { createFileRoute, redirect } from '@tanstack/react-router'

export const Route = createFileRoute('/san-pham_/$id')({
  beforeLoad: ({ params }) => {
    throw redirect({
      to: '/products/$id',
      params,
      replace: true,
      statusCode: 308,
    })
  },
})
