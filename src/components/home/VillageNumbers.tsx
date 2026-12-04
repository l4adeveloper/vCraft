import { CountUp } from '#/components/ui/CountUp'
import { Reveal } from '#/components/ui/Reveal'
import { daysBetween } from '#/lib/format'
import type { HomeShowcase } from '#/lib/artisan'

/** Dải số liệu ngay dưới hero, đếm từ dữ liệu của các xưởng đã được duyệt. */
export function VillageNumbers({
  counts,
  latestBatch,
}: Pick<HomeShowcase, 'counts' | 'latestBatch'>) {
  const days = latestBatch
    ? daysBetween(latestBatch.startedAt, latestBatch.finishedAt)
    : 0
  const items = [
    {
      value: counts.workshops,
      unit: 'xưởng',
      label: 'đã được duyệt trên vCraft',
    },
    {
      value: counts.products,
      unit: 'sản phẩm',
      label: 'do các xưởng đăng chào bán',
    },
    days > 1
      ? {
          value: days,
          unit: 'ngày',
          label: `cho lô ${latestBatch?.name ?? ''}, từ đất đến thành phẩm`,
        }
      : {
          value: counts.batches,
          unit: 'lô',
          label: 'có nhật ký sản xuất và mã QR',
        },
    { value: 1250, unit: '°C', label: 'ở đỉnh lửa của một đêm lò' },
  ]

  return (
    <Reveal>
      <dl className="numbers shell" aria-label="Làng nghề qua vài con số">
        {items.map((item) => (
          <div key={item.unit}>
            <dt>
              <CountUp value={item.value} />
              <small>{item.unit}</small>
            </dt>
            <dd>{item.label}</dd>
          </div>
        ))}
      </dl>
    </Reveal>
  )
}
