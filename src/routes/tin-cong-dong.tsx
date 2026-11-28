import { createFileRoute, redirect } from '@tanstack/react-router'

export const Route = createFileRoute('/tin-cong-dong')({
  beforeLoad: () => {
    throw redirect({ to: '/community-news', replace: true, statusCode: 308 })
  },
})
