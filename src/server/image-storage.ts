import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import {
  DeleteObjectCommand,
  GetObjectCommand,
  NoSuchKey,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3'
import { IMAGE_VARIANTS } from '#/lib/images'
import { UUID_V4 } from './http'
import type { ImageVariant } from '#/lib/images'

/** Keep public /images URLs stable while storing private objects in S3. */
export function createImageStorage(
  env: NodeJS.ProcessEnv = process.env,
  client?: S3Client,
) {
  const driver = env.UPLOAD_STORAGE?.trim() || 'local'
  if (driver !== 'local' && driver !== 's3') {
    throw new Error('UPLOAD_STORAGE must be local or s3.')
  }
  const root = path.resolve(env.UPLOAD_DIR?.trim() || 'storage/uploads')
  const bucket = env.AWS_BUCKET_NAME?.trim()
  if (driver === 's3' && (!bucket || !env.AWS_REGION?.trim())) {
    throw new Error('S3 image storage requires AWS_BUCKET_NAME and AWS_REGION.')
  }
  const s3 =
    driver === 's3'
      ? (client ?? new S3Client({ region: env.AWS_REGION, maxAttempts: 3 }))
      : undefined

  function key(id: string, variant: ImageVariant) {
    if (!UUID_V4.test(id) || !Object.hasOwn(IMAGE_VARIANTS, variant)) {
      throw new Error('Invalid uploaded image ID or variant.')
    }
    return `uploads/${id.toLowerCase()}/${variant}.webp`
  }

  function localFile(id: string, variant: ImageVariant) {
    key(id, variant)
    return path.join(root, id.toLowerCase(), `${variant}.webp`)
  }

  async function readLocal(id: string, variant: ImageVariant) {
    try {
      return await readFile(localFile(id, variant))
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
      throw error
    }
  }

  return {
    async write(id: string, variant: ImageVariant, data: Buffer) {
      const objectKey = key(id, variant)
      if (s3) {
        await s3.send(
          new PutObjectCommand({
            Bucket: bucket,
            Key: objectKey,
            Body: data,
            ContentType: 'image/webp',
            CacheControl: 'public, max-age=31536000, immutable',
          }),
        )
      } else {
        await mkdir(path.dirname(localFile(id, variant)), { recursive: true })
        await writeFile(localFile(id, variant), data)
      }
    },

    async read(id: string, variant: ImageVariant): Promise<Buffer | null> {
      const objectKey = key(id, variant)
      if (s3) {
        try {
          const result = await s3.send(
            new GetObjectCommand({
              Bucket: bucket,
              Key: objectKey,
            }),
          )
          if (!result.Body) throw new Error('S3 image response has no body.')
          return Buffer.from(await result.Body.transformToByteArray())
        } catch (error) {
          // Legacy images remain readable during migration; outages are errors.
          if (!(error instanceof NoSuchKey)) throw error
        }
      }
      return readLocal(id, variant)
    },

    async remove(id: string) {
      // Validate before touching either storage backend.
      key(id, 'large')
      if (s3) {
        const results = await Promise.allSettled(
          (Object.keys(IMAGE_VARIANTS) as Array<ImageVariant>).map((variant) =>
            s3.send(
              new DeleteObjectCommand({
                Bucket: bucket,
                Key: key(id, variant),
              }),
            ),
          ),
        )
        const failed = results.find((result) => result.status === 'rejected')
        if (failed?.status === 'rejected') throw failed.reason
      }
      await rm(path.join(root, id.toLowerCase()), {
        recursive: true,
        force: true,
      })
    },
  }
}

let instance: ReturnType<typeof createImageStorage> | undefined

export function imageStorage() {
  return (instance ??= createImageStorage())
}
