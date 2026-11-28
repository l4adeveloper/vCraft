import { createFileRoute, redirect } from '@tanstack/react-router'

export const Route = createFileRoute('/san-pham')({
  beforeLoad: ({ location }) => {
    const workshop = new URLSearchParams(location.searchStr).get('xuong')
    throw redirect({
      to: '/products',
      search: workshop === null ? {} : { workshop },
      replace: true,
      statusCode: 308,
    })
  },
})
