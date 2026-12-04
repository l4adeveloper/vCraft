import { useContext, useEffect, useId, useRef, useState } from 'react'
import { formatNumber } from '#/lib/format'
import {
  ACCEPTED_IMAGE_TYPES,
  MAX_UPLOAD_BYTES,
  parseImageUrl,
  thumbUrl,
} from '#/lib/images'
import { FieldErrors, UPLOADER_CHANGE } from './field-errors'
import type { ChangeEvent, DragEvent } from 'react'

interface Item {
  key: number
  /** Đường dẫn đã lưu được (ảnh tải lên hoặc đường dẫn HTTPS). */
  url?: string
  /** Ảnh xem trước tạm trong lúc đang tải. */
  preview?: string
  progress: number
  error?: string
  name: string
}

interface ImageUploaderProps {
  /** Tên trường ẩn mà form đọc: các đường dẫn, mỗi dòng một đường dẫn. */
  name: string
  label: string
  max: number
  defaultUrls?: Array<string>
  required?: boolean
  hint?: string
}

const MAX_MB = formatNumber(MAX_UPLOAD_BYTES / 1024 / 1024)

function uploadError(status: number) {
  if (status === 413) return `Ảnh lớn hơn ${MAX_MB} MB`
  if (status === 415)
    return 'Không đọc được ảnh. Hãy chọn tệp JPG, PNG, WebP hoặc AVIF'
  if (status === 429)
    return 'Bạn đã tải quá nhiều ảnh trong một giờ. Thử lại sau'
  if (status === 403) return 'Tài khoản chưa được phép tải ảnh'
  return 'Chưa tải được ảnh. Vui lòng thử lại'
}

/** Gửi một ảnh lên máy chủ, báo tiến độ qua `onProgress` (0–1). */
function upload(file: File, onProgress: (share: number) => void) {
  return new Promise<{ url: string }>((resolve, reject) => {
    const request = new XMLHttpRequest()
    request.open('POST', '/api/uploads')
    request.responseType = 'json'
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(event.loaded / event.total)
    }
    request.onload = () => {
      if (request.status === 401) {
        window.location.replace('/login')
        return
      }
      const body = request.response as { url?: unknown } | null
      if (request.status === 200 && typeof body?.url === 'string') {
        resolve({ url: body.url })
      } else {
        reject(new Error(uploadError(request.status)))
      }
    }
    request.onerror = () =>
      reject(new Error('Không thể kết nối. Vui lòng thử lại'))
    const data = new FormData()
    data.append('file', file)
    request.send(data)
  })
}

/**
 * Ô tải ảnh: chọn hoặc kéo thả nhiều ảnh, xem trước, theo dõi tiến độ và xóa.
 * Máy chủ nén ảnh thành WebP; giá trị của form là các đường dẫn đã lưu.
 */
export function ImageUploader({
  name,
  label,
  max,
  defaultUrls = [],
  required = false,
  hint,
}: ImageUploaderProps) {
  const id = useId()
  const nextKey = useRef(0)
  const fileInput = useRef<HTMLInputElement>(null)
  const hidden = useRef<HTMLInputElement>(null)
  const initial = () =>
    defaultUrls.map((url) => ({
      key: nextKey.current++,
      url,
      progress: 1,
      name: '',
    }))
  const [items, setItems] = useState<Array<Item>>(initial)
  const [notice, setNotice] = useState('')
  const [dragging, setDragging] = useState(false)
  const [link, setLink] = useState('')
  const fieldError = useContext(FieldErrors)[name]

  const saved = items.flatMap((item) => (item.url ? [item.url] : []))
  const uploading = items.some((item) => !item.url && !item.error)
  const free = max - items.filter((item) => !item.error).length

  // Khi form tạo mới được làm trống sau lúc lưu, trả ô ảnh về trạng thái ban đầu.
  useEffect(() => {
    const form = hidden.current?.form
    if (!form) return
    const reset = () => setItems(initial())
    form.addEventListener('reset', reset)
    return () => form.removeEventListener('reset', reset)
  })

  // React không phát onChange cho trường ẩn, nên báo cho form bằng sự kiện riêng
  // để form kiểm tra lại lỗi đang hiện (ví dụ "Tải lên ảnh sản phẩm").
  const value = saved.join('\n')
  useEffect(() => {
    hidden.current?.dispatchEvent(new Event(UPLOADER_CHANGE, { bubbles: true }))
  }, [value, uploading])

  function update(key: number, change: Partial<Item>) {
    setItems((current) =>
      current.map((item) => (item.key === key ? { ...item, ...change } : item)),
    )
  }

  function addFiles(list: FileList | Array<File>) {
    const files = Array.from(list)
    const accepted: Array<File> = []
    const problems: Array<string> = []
    for (const file of files) {
      if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) {
        problems.push(`${file.name}: chỉ nhận JPG, PNG, WebP, AVIF hoặc GIF`)
      } else if (file.size > MAX_UPLOAD_BYTES) {
        problems.push(`${file.name}: lớn hơn ${MAX_MB} MB`)
      } else if (accepted.length >= free) {
        problems.push(`${file.name}: đã đủ ${max} ảnh`)
      } else {
        accepted.push(file)
      }
    }
    setNotice(problems.join('. '))

    for (const file of accepted) {
      const key = nextKey.current++
      const preview = URL.createObjectURL(file)
      setItems((current) => [
        ...current,
        { key, preview, progress: 0, name: file.name },
      ])
      upload(file, (progress) => update(key, { progress }))
        .then(({ url }) => {
          update(key, { url, progress: 1 })
        })
        .catch((error: unknown) => {
          update(key, {
            error: error instanceof Error ? error.message : uploadError(0),
          })
        })
        .finally(() => URL.revokeObjectURL(preview))
    }
  }

  function addLink() {
    const url = parseImageUrl(link)
    if (!url) {
      setNotice('Đường dẫn ảnh phải bắt đầu bằng https://')
      return
    }
    if (free <= 0) {
      setNotice(`Đã đủ ${max} ảnh`)
      return
    }
    setItems((current) => [
      ...current,
      { key: nextKey.current++, url, progress: 1, name: '' },
    ])
    setLink('')
    setNotice('')
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    setDragging(false)
    if (event.dataTransfer.files.length) addFiles(event.dataTransfer.files)
  }

  const errorId = `${id}-error`
  const hintId = `${id}-hint`

  return (
    <div
      className={fieldError ? 'field uploader is-invalid' : 'field uploader'}
      role="group"
      aria-labelledby={`${id}-label`}
    >
      <p className="uploader__label" id={`${id}-label`}>
        {label}
        {required && (
          <span className="field__mark" aria-hidden="true">
            {' '}
            *
          </span>
        )}
      </p>
      <input
        ref={hidden}
        type="hidden"
        name={name}
        value={value}
        data-uploader=""
        data-required={required ? '' : undefined}
        data-busy={uploading ? '' : undefined}
        data-focus={`${id}-pick`}
      />

      {items.length > 0 && (
        <ul className="uploader__grid">
          {items.map((item, index) => {
            const src = item.url ? thumbUrl(item.url) : item.preview
            return (
              <li
                key={item.key}
                className={
                  item.error ? 'uploader__tile is-error' : 'uploader__tile'
                }
              >
                {src && !item.error && (
                  <img
                    src={src}
                    alt={`${label} ${index + 1}`}
                    referrerPolicy="no-referrer"
                  />
                )}
                {!item.url && !item.error && (
                  <span
                    className="uploader__progress"
                    role="progressbar"
                    aria-label={`Đang tải ${item.name}`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.round(item.progress * 100)}
                  >
                    <span style={{ width: `${item.progress * 100}%` }} />
                  </span>
                )}
                {item.error && (
                  <span className="uploader__tile-error" role="alert">
                    {item.error}
                  </span>
                )}
                <button
                  type="button"
                  className="uploader__remove"
                  aria-label={`Xóa ảnh ${index + 1}`}
                  onClick={() =>
                    setItems((current) =>
                      current.filter((entry) => entry.key !== item.key),
                    )
                  }
                >
                  ×
                </button>
              </li>
            )
          })}
        </ul>
      )}

      {free > 0 && (
        <div
          className={dragging ? 'uploader__drop is-dragging' : 'uploader__drop'}
          onDragOver={(event) => {
            event.preventDefault()
            setDragging(true)
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
        >
          <button
            id={`${id}-pick`}
            type="button"
            className="btn btn--ghost btn--small"
            aria-describedby={[hintId, fieldError && errorId]
              .filter(Boolean)
              .join(' ')}
            onClick={() => fileInput.current?.click()}
          >
            Chọn ảnh từ máy
          </button>
          <span>hoặc kéo thả ảnh vào đây</span>
          <input
            ref={fileInput}
            className="sr-only"
            type="file"
            tabIndex={-1}
            aria-hidden="true"
            accept={ACCEPTED_IMAGE_TYPES.join(',')}
            multiple={max > 1}
            onChange={(event: ChangeEvent<HTMLInputElement>) => {
              if (event.target.files) addFiles(event.target.files)
              event.target.value = ''
            }}
          />
        </div>
      )}

      <small id={hintId}>
        {hint ? `${hint}. ` : ''}JPG, PNG, WebP, AVIF hoặc GIF, tối đa {MAX_MB}{' '}
        MB mỗi ảnh; còn {formatNumber(Math.max(0, free))}/{max} chỗ. Ảnh được
        nén và bỏ thông tin vị trí khi lưu
      </small>

      {free > 0 && (
        <details className="uploader__link">
          <summary>Dùng đường dẫn ảnh có sẵn</summary>
          <div>
            <label className="sr-only" htmlFor={`${id}-link`}>
              Đường dẫn ảnh HTTPS
            </label>
            <input
              id={`${id}-link`}
              type="url"
              inputMode="url"
              placeholder="https://…"
              value={link}
              onChange={(event) => setLink(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  addLink()
                }
              }}
            />
            <button
              type="button"
              className="btn btn--ghost btn--small"
              onClick={addLink}
            >
              Thêm
            </button>
          </div>
        </details>
      )}

      {notice && (
        <small className="field__error" role="alert">
          {notice}
        </small>
      )}
      {fieldError && (
        <small id={errorId} className="field__error">
          {fieldError}
        </small>
      )}
    </div>
  )
}
