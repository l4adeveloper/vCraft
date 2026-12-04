import { formatDate, pad2 } from '#/lib/format'
import { thumbUrl } from '#/lib/images'
import type { BatchMilestone } from '#/lib/artisan'

/** Các mốc trong vòng đời của một lô, theo thứ tự thời gian, kèm ảnh minh chứng. */
export function BatchTimeline({
  journal,
  batchName,
}: {
  journal: Array<BatchMilestone>
  batchName: string
}) {
  return (
    <ol className="batch-timeline">
      {journal.map((milestone, index) => (
        <li
          key={`${index}-${milestone.stage}`}
          className="batch-timeline__item"
        >
          <span className="batch-timeline__no" aria-hidden="true">
            {pad2(index + 1)}
          </span>
          <div className="batch-timeline__body">
            <time dateTime={milestone.date}>{formatDate(milestone.date)}</time>
            <h3>{milestone.stage}</h3>
            {milestone.note && <p>{milestone.note}</p>}
            {milestone.photoUrls.length > 0 && (
              <ul
                className="batch-timeline__photos"
                aria-label={`Ảnh minh chứng: ${milestone.stage}`}
              >
                {milestone.photoUrls.map((url, photo) => (
                  <li key={url}>
                    <a href={url} target="_blank" rel="noreferrer">
                      <img
                        src={thumbUrl(url)}
                        alt={`${milestone.stage}, lô ${batchName}, ảnh ${photo + 1}`}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                      />
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </li>
      ))}
    </ol>
  )
}
