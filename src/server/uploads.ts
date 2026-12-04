import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'
import {
  IMAGE_VARIANTS,
  MAX_UPLOAD_BYTES,
  uploadedImageUrl,
} from '#/lib/images'
import { database } from './db'
import { UUID_V4 } from './http'
import type { ImageVariant } from '#/lib/images'

/** Số ảnh tối đa một tài khoản được tải lên trong một giờ. */
const HOURLY_LIMIT = 120
/** Chặn ảnh "bom giải nén": tối đa khoảng 40 megapixel. */
const MAX_INPUT_PIXELS = 40_000_000
const ACCEPTED_FORMATS = new Set(['jpeg', 'png', 'webp', 'heif', 'gif', 'tiff'])

function uploadRoot() {
  return path.resolve(process.env.UPLOAD_DIR?.trim() || 'storage/uploads')
}

function imageFile(id: string, variant: ImageVariant) {
  return path.join(uploadRoot(), id, `${variant}.webp`)
}

export type UploadResult =
  | {
      status: 200
      url: string
      thumbUrl: string
      width: number
      height: number
    }
  | { status: 413 | 415 | 429 }

/**
 * Kiểm tra tệp là ảnh, xoay theo EXIF, bỏ siêu dữ liệu (kể cả vị trí GPS) và
 * lưu hai bản WebP: bản lớn tối đa 1600px và bản thu nhỏ tối đa 480px.
 */
export async function saveUploadedImage(
  email: string,
  file: File,
): Promise<UploadResult> {
  if (file.size === 0 || file.size > MAX_UPLOAD_BYTES) return { status: 413 }

  const db = database()
  const recent = await db.query<{ count: number }>(
    `SELECT COUNT(*)::int AS count FROM uploaded_images
     WHERE owner_email = $1 AND created_at > CURRENT_TIMESTAMP - interval '1 hour'`,
    [email],
  )
  if (recent.rows[0].count >= HOURLY_LIMIT) return { status: 429 }

  const input = Buffer.from(await file.arrayBuffer())
  const options = {
    limitInputPixels: MAX_INPUT_PIXELS,
    failOn: 'error' as const,
  }
  let large: { data: Buffer; info: sharp.OutputInfo }
  let thumb: Buffer
  try {
    const metadata = await sharp(input, options).metadata()
    if (!ACCEPTED_FORMATS.has(metadata.format)) {
      return { status: 415 }
    }
    const base = sharp(input, options).rotate()
    const resize = (size: number) => ({
      width: size,
      height: size,
      fit: 'inside' as const,
      withoutEnlargement: true,
    })
    large = await base
      .clone()
      .resize(resize(IMAGE_VARIANTS.large))
      .webp({ quality: 80 })
      .toBuffer({ resolveWithObject: true })
    thumb = await base
      .clone()
      .resize(resize(IMAGE_VARIANTS.thumb))
      .webp({ quality: 72 })
      .toBuffer()
  } catch {
    // Không đọc được ảnh: tệp hỏng, không phải ảnh, hoặc định dạng như HEIC chưa hỗ trợ.
    return { status: 415 }
  }

  const id = crypto.randomUUID()
  const folder = path.join(uploadRoot(), id)
  await mkdir(folder, { recursive: true })
  try {
    await writeFile(imageFile(id, 'large'), large.data)
    await writeFile(imageFile(id, 'thumb'), thumb)
    await db.query(
      `INSERT INTO uploaded_images (id, owner_email, width, height, bytes)
       VALUES ($1, $2, $3, $4, $5)`,
      [
        id,
        email,
        large.info.width,
        large.info.height,
        large.data.length + thumb.length,
      ],
    )
  } catch (error) {
    await rm(folder, { recursive: true, force: true })
    throw error
  }
  return {
    status: 200,
    url: uploadedImageUrl(id, 'large'),
    thumbUrl: uploadedImageUrl(id, 'thumb'),
    width: large.info.width,
    height: large.info.height,
  }
}

/** Đọc một bản ảnh đã lưu; `null` nếu mã hoặc tên bản không hợp lệ hay tệp không còn. */
export async function readUploadedImage(id: string, file: string) {
  const variant = file.replace(/\.webp$/, '')
  if (!UUID_V4.test(id) || !Object.hasOwn(IMAGE_VARIANTS, variant)) return null
  try {
    return await readFile(imageFile(id.toLowerCase(), variant as ImageVariant))
  } catch {
    return null
  }
}
