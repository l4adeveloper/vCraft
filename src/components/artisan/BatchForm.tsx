import { useId, useRef, useState } from 'react'
import {
  MAX_BATCH_MILESTONES,
  MAX_MILESTONE_NOTE_LENGTH,
  MAX_MILESTONE_PHOTOS,
  MAX_STAGE_LENGTH,
  PRODUCTION_STAGES,
} from '#/lib/artisan'
import { isoDate } from '#/lib/quote'
import { ImageUploader } from './ImageUploader'
import { workshopPhotoUrls } from './workspace-validation'
import type { BatchMilestone, ProductionBatch } from '#/lib/artisan'
import { WorkspaceField, WorkspaceForm } from './workspace-form'

type MilestoneRow = BatchMilestone & { key: number }

function defaultMilestones(): Array<BatchMilestone> {
  return PRODUCTION_STAGES.map((stage) => ({
    stage,
    date: '',
    note: '',
    photoUrls: [],
  }))
}

/**
 * Lô sản xuất: tên lô và danh sách mốc theo thứ tự thời gian. Mỗi mốc có công
 * đoạn, ngày làm, ghi chú và tối đa 4 ảnh minh chứng.
 */
export function BatchForm({ batch }: { batch?: ProductionBatch }) {
  const pendingId = useRef<string | null>(null)
  const nextKey = useRef(0)
  const stageList = useId()
  const toRows = (milestones: Array<BatchMilestone>) =>
    milestones.map((milestone) => ({ ...milestone, key: nextKey.current++ }))
  const [rows, setRows] = useState<Array<MilestoneRow>>(() =>
    toRows(batch?.journal ?? defaultMilestones()),
  )

  return (
    <WorkspaceForm
      action="batch"
      label={batch ? 'Lưu lô sản xuất' : 'Tạo lô và mã QR'}
      read={(fields) => ({
        id: batch?.id ?? (pendingId.current ??= crypto.randomUUID()),
        name: fields.get('name'),
        journal: rows.map(({ key }) => ({
          stage: fields.get(`stage-${key}`),
          date: fields.get(`date-${key}`),
          note: fields.get(`note-${key}`),
          photoUrls: workshopPhotoUrls(
            String(fields.get(`photos-${key}`) ?? ''),
          ),
        })),
      })}
      onSaved={(form) => {
        if (!batch) {
          pendingId.current = null
          form.reset()
          setRows(toRows(defaultMilestones()))
        }
      }}
    >
      <WorkspaceField
        name="name"
        label="Tên lô"
        defaultValue={batch?.name}
        required
        minLength={2}
        maxLength={120}
        hint="Ví dụ: Lô bình men lam tháng 11. Mọi sản phẩm cùng lô dùng chung nhật ký và mã QR"
      />
      <datalist id={stageList}>
        {PRODUCTION_STAGES.map((stage) => (
          <option key={stage} value={stage} />
        ))}
      </datalist>
      <fieldset className="artisan-journal-fields">
        <legend>Nhật ký sản xuất của lô</legend>
        <p>
          Ghi các mốc theo thứ tự thời gian, kèm ảnh minh chứng nếu có. Các mốc
          có thể diễn ra cùng ngày
        </p>
        <ol className="batch-milestones">
          {rows.map((row, index) => (
            <li className="batch-milestone" key={row.key}>
              <div className="batch-milestone__head">
                <span>Mốc {index + 1}</span>
                {rows.length > 1 && (
                  <button
                    type="button"
                    className="text-button"
                    onClick={() =>
                      setRows((current) =>
                        current.filter((item) => item.key !== row.key),
                      )
                    }
                  >
                    Xóa mốc {index + 1}
                  </button>
                )}
              </div>
              <div className="artisan-form__pair">
                <WorkspaceField
                  name={`stage-${row.key}`}
                  label="Công đoạn"
                  list={stageList}
                  defaultValue={row.stage}
                  required
                  maxLength={MAX_STAGE_LENGTH}
                />
                <WorkspaceField
                  name={`date-${row.key}`}
                  label="Ngày thực hiện"
                  type="date"
                  required
                  min="0001-01-01"
                  max={isoDate(0)}
                  defaultValue={row.date}
                />
              </div>
              <WorkspaceField
                name={`note-${row.key}`}
                label="Ghi chú"
                maxLength={MAX_MILESTONE_NOTE_LENGTH}
                defaultValue={row.note}
              />
              <ImageUploader
                name={`photos-${row.key}`}
                label={`Ảnh minh chứng mốc ${index + 1}`}
                max={MAX_MILESTONE_PHOTOS}
                defaultUrls={row.photoUrls}
                hint="Không bắt buộc"
              />
            </li>
          ))}
        </ol>
        {rows.length < MAX_BATCH_MILESTONES && (
          <button
            type="button"
            className="btn btn--ghost btn--small"
            onClick={() =>
              setRows((current) => [
                ...current,
                {
                  stage: '',
                  date: '',
                  note: '',
                  photoUrls: [],
                  key: nextKey.current++,
                },
              ])
            }
          >
            + Thêm mốc
          </button>
        )}
      </fieldset>
    </WorkspaceForm>
  )
}
