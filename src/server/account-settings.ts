import { isEmail } from '#/lib/validation'
import {
  changeAccountPassword,
  isCurrentPassword,
  isNewPassword,
  updateAccountProfile,
} from './auth'
import { cleanText, record, reply } from './http'
import type { SignupRole } from '#/lib/account'

const accountChangeStatus = {
  changed: 200,
  forbidden: 401,
  'email-in-use': 409,
  conflict: 412,
  'incorrect-password': 422,
  'password-required': 428,
  limited: 429,
} as const

export async function saveAccountSettings(
  account: { email: string; role: SignupRole },
  action: unknown,
  data: unknown,
) {
  if (!record(data)) return reply({}, 400)
  if (action === 'account-password') {
    const { currentPassword, newPassword } = data
    if (!isCurrentPassword(currentPassword) || !isNewPassword(newPassword))
      return reply({}, 400)
    const result = await changeAccountPassword(
      account.email,
      account.role,
      currentPassword,
      newPassword,
    )
    return reply({}, accountChangeStatus[result])
  }

  if (action !== 'account') return reply({}, 400)
  const name = cleanText(data.displayName, 2, 100)
  const email = cleanText(data.email, 3, 254)?.toLowerCase()
  if (!name || !email || !isEmail(email)) return reply({}, 400)
  const result = await updateAccountProfile(
    account.email,
    account.role,
    email,
    name,
    data.currentPassword,
  )
  return reply({}, accountChangeStatus[result])
}
