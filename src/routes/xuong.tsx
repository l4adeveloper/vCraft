import { createFileRoute, redirect } from '@tanstack/react-router'

/** Đường dẫn tiếng Việt cho danh bạ các hộ. */
export const Route = createFileRoute('/xuong')({
  beforeLoad: ({ location }) => {
    const type = new URLSearchParams(location.searchStr).get('loai')
    throw redirect({
      to: '/workshops',
      search: type === null ? {} : { type },
      replace: true,
      statusCode: 308,
    })
  },
})
