export const VISIT_DAYS = [
  { day: 1, label: 'Thứ Hai' },
  { day: 2, label: 'Thứ Ba' },
  { day: 3, label: 'Thứ Tư' },
  { day: 4, label: 'Thứ Năm' },
  { day: 5, label: 'Thứ Sáu' },
  { day: 6, label: 'Thứ Bảy' },
  { day: 7, label: 'Chủ nhật' },
] as const

export interface WorkshopOpeningHours {
  days: Array<number>
  opensAt: string | null
  closesAt: string | null
  appointmentOnly: boolean
}

export function isVisitTime(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length === 5 &&
    /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)
  )
}

export function parseWorkshopOpeningHours(
  value: unknown,
): WorkshopOpeningHours | null | undefined {
  if (value === null) return null
  if (typeof value !== 'object' || Array.isArray(value)) return
  const { days, opensAt, closesAt, appointmentOnly } = value as Record<
    string,
    unknown
  >
  if (!Array.isArray(days) || typeof appointmentOnly !== 'boolean') return
  if (!days.length && opensAt === null && closesAt === null)
    return appointmentOnly
      ? { days: [], opensAt, closesAt, appointmentOnly }
      : null

  const orderedDays = VISIT_DAYS.map(({ day }) => day).filter((day) =>
    days.includes(day),
  )
  if (
    !orderedDays.length ||
    days.length !== orderedDays.length ||
    !isVisitTime(opensAt) ||
    !isVisitTime(closesAt) ||
    opensAt === closesAt
  )
    return
  return { days: orderedDays, opensAt, closesAt, appointmentOnly }
}

export function formatWorkshopHours(hours: WorkshopOpeningHours | null) {
  if (!hours?.opensAt || !hours.closesAt) return null
  const labels = VISIT_DAYS.filter(({ day }) => hours.days.includes(day)).map(
    ({ day, label }) => ({ day, label: label.replace(/^Thứ/, 'thứ') }),
  )
  const first = labels.at(0)
  const last = labels.at(-1)
  let days = labels.map(({ label }) => label).join(', ')
  if (labels.length === 7) days = 'hằng ngày'
  else if (
    first &&
    last &&
    labels.length >= 3 &&
    last.day - first.day + 1 === labels.length
  )
    days = `${first.label} đến ${last.label}`
  const overnight = hours.closesAt < hours.opensAt ? ' hôm sau' : ''
  return `${hours.opensAt} – ${hours.closesAt}${overnight}, ${days}`
}

const vietnamClock = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Ho_Chi_Minh',
  weekday: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})
const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

export function vietnamVisitTime(now: Date | number) {
  const parts = vietnamClock.formatToParts(now)
  const day =
    weekdays.indexOf(
      parts.find((part) => part.type === 'weekday')?.value ?? '',
    ) + 1
  const hour = parts.find((part) => part.type === 'hour')?.value
  const minute = parts.find((part) => part.type === 'minute')?.value
  return { day, time: `${hour}:${minute}` }
}

export function isWorkshopOpen(
  hours: WorkshopOpeningHours | null,
  { day, time }: ReturnType<typeof vietnamVisitTime>,
) {
  if (!hours?.opensAt || !hours.closesAt || hours.appointmentOnly) return false
  const { days, opensAt, closesAt } = hours
  if (opensAt < closesAt)
    return days.includes(day) && time >= opensAt && time < closesAt
  const previousDay = day === 1 ? 7 : day - 1
  return (
    (days.includes(day) && time >= opensAt) ||
    (days.includes(previousDay) && time < closesAt)
  )
}
