// Copy legacy images without deleting local files or changing existing URLs.
import { readFile, readdir } from 'node:fs/promises'
import path from 'node:path'
import {
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3'
import { IMAGE_VARIANTS } from '../src/lib/images.ts'
import { UUID_V4 } from '../src/server/http.ts'

if (
  process.env.UPLOAD_STORAGE !== 's3' ||
  !process.env.AWS_BUCKET_NAME?.trim() ||
  !process.env.AWS_REGION?.trim()
) {
  throw new Error(
    'Set UPLOAD_STORAGE=s3, AWS_BUCKET_NAME and AWS_REGION first.',
  )
}

const root = path.resolve(process.env.UPLOAD_DIR?.trim() || 'storage/uploads')
const s3 = new S3Client({ region: process.env.AWS_REGION })
const Bucket = process.env.AWS_BUCKET_NAME.trim()
let copied = 0
let existing = 0
try {
  for (const folder of await readdir(root, { withFileTypes: true })) {
    if (!folder.isDirectory() || !UUID_V4.test(folder.name)) continue
    for (const variant of Object.keys(IMAGE_VARIANTS)) {
      const data = await readFile(
        path.join(root, folder.name, `${variant}.webp`),
      )
      const Key = `uploads/${folder.name.toLowerCase()}/${variant}.webp`
      try {
        await s3.send(
          new PutObjectCommand({
            Bucket,
            Key,
            Body: data,
            ContentType: 'image/webp',
            CacheControl: 'public, max-age=31536000, immutable',
            IfNoneMatch: '*',
          }),
        )
        copied++
      } catch (error) {
        if (error.$metadata?.httpStatusCode !== 412) throw error
        existing++
      }
      const result = await s3.send(new GetObjectCommand({ Bucket, Key }))
      const stored = result.Body && (await result.Body.transformToByteArray())
      if (!stored || !data.equals(Buffer.from(stored))) {
        throw new Error(
          `S3 verification failed for ${Key}; local file retained.`,
        )
      }
    }
  }
  console.log(
    `S3 migration verified: ${copied} copied, ${existing} already present. Local files retained.`,
  )
} finally {
  s3.destroy()
}
