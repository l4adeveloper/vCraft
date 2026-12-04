import { useId, useRef } from 'react'
import { ImageUploader } from '#/components/artisan/ImageUploader'
import { formatDateTime } from '#/lib/format'
import { imageSrcSet, thumbUrl } from '#/lib/images'
import { MAX_PROGRESS_PHOTOS, PROGRESS_STAGES } from '#/lib/quotation'
import type { ProgressEntry } from '#/lib/quotation'
import type { FormEvent } from 'react'

/** Các mốc tiến độ của một đơn, mới nhất ở trên cùng. */
export function ProgressTimeline({
  entries,
  empty,
}: {
  entries: Array<ProgressEntry>
  empty: string
}) {
  const latest = entries.at(-1)
  const percent = [...entries]
    .reverse()
    .find((entry) => entry.percent !== null)?.percent
  return (
    <section className="order-progress" aria-label="Tiến độ đơn hàng">
      <header className="order-progress__head">
        <h4>Tiến độ</h4>
        {percent != null && (
          <span className="order-progress__percent">{percent}%</span>
        )}
      </header>
      {percent != null && (
        <div
          className="order-progress__bar"
          role="progressbar"
          aria-label="Phần trăm hoàn thành"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
        >
          <span style={{ width: `${percent}%` }} />
        </div>
      )}
      {latest ? (
        <ol className="order-progress__list">
          {[...entries].reverse().map((entry) => (
            <li key={entry.id}>
              <div className="order-progress__line">
                <strong>{entry.stage}</strong>
                <time dateTime={entry.createdAt}>
                  {formatDateTime(entry.createdAt)}
                </time>
              </div>
              {entry.note && <p>{entry.note}</p>}
              {entry.photoUrls.length > 0 && (
                <ul className="order-progress__photos">
                  {entry.photoUrls.map((url, index) => (
                    <li key={url}>
                      <a href={url} target="_blank" rel="noreferrer">
                        <img
                          src={thumbUrl(url)}
                          srcSet={imageSrcSet(url)}
                          sizes="96px"
                          alt={`${entry.stage}, ảnh ${index + 1}`}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                        />
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ol>
      ) : (
        <p className="order-progress__empty">{empty}</p>
      )}
    </section>
  )
}

/** Form xưởng ghi một mốc tiến độ mới cho đơn đang làm. */
export function ProgressForm({
  disabled,
  lastPercent,
  onSubmit,
}: {
  disabled: boolean
  lastPercent: number | null
  onSubmit: (entry: {
    stage: string
    note: string
    percent: number | null
    photoUrls: Array<string>
  }) => Promise<boolean>
}) {
  const id = useId()
  const form = useRef<HTMLFormElement>(null)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const target = event.currentTarget
    if (target.querySelector('[data-busy]')) return
    const fields = new FormData(target)
    const percent = String(fields.get('percent') ?? '').trim()
    const saved = await onSubmit({
      stage: String(fields.get('stage') ?? '').trim(),
      note: String(fields.get('note') ?? '').trim(),
      percent: percent ? Number(percent) : null,
      photoUrls: String(fields.get('photos') ?? '')
        .split('\n')
        .filter(Boolean),
    })
    if (saved) target.reset()
  }

  return (
    <details className="order-progress__compose">
      <summary>Cập nhật tiến độ cho khách</summary>
      <form
        ref={form}
        className="artisan-form"
        method="post"
        onSubmit={(event) => void submit(event)}
      >
        <fieldset disabled={disabled}>
          <div className="artisan-form__pair">
            <label className="field">
              Công đoạn
              <input
                name="stage"
                list={`${id}-stages`}
                required
                maxLength={80}
                placeholder="Ví dụ: Tráng men"
              />
              <datalist id={`${id}-stages`}>
                {PROGRESS_STAGES.map((stage) => (
                  <option key={stage} value={stage} />
                ))}
              </datalist>
            </label>
            <label className="field">
              Hoàn thành (%)
              <input
                name="percent"
                type="number"
                min={lastPercent ?? 0}
                max={100}
                step={5}
                placeholder={
                  lastPercent === null ? '0–100' : `≥ ${lastPercent}`
                }
              />
            </label>
          </div>
          <label className="field">
            Ghi chú cho khách <small>(không bắt buộc)</small>
            <textarea name="note" rows={2} maxLength={600} />
          </label>
          <ImageUploader
            name="photos"
            label="Ảnh minh chứng"
            max={MAX_PROGRESS_PHOTOS}
            hint="Không bắt buộc"
          />
          <button type="submit" className="btn btn--primary btn--small">
            Gửi cập nhật
          </button>
        </fieldset>
      </form>
    </details>
  )
}
