import { createFileRoute, redirect } from '@tanstack/react-router'
import { AuthForm } from '#/components/account/AuthForm'
import { getCurrentAccount } from '#/server/account'

export const Route = createFileRoute('/login')({
  validateSearch: (search: Record<string, unknown>): { redirect?: 'cart' } => ({
    redirect: search.redirect === 'cart' ? 'cart' : undefined,
  }),
  beforeLoad: async () => {
    const account = await getCurrentAccount()
    if (account)
      throw redirect({
        to: '/home',
        replace: true,
      })
  },
  head: () => ({
    meta: [
      { title: 'Đăng nhập — vCraft' },
      { name: 'robots', content: 'noindex' },
    ],
  }),
  component: Login,
})

function Login() {
  const { redirect: destination } = Route.useSearch()
  return (
    <AuthForm
      mode="login"
      redirectTo={destination === 'cart' ? '/cart' : undefined}
    />
  )
}
