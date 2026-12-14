import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile, mkdir } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { describe, it } from 'node:test'
import { NoSuchKey, S3Client, S3ServiceException } from '@aws-sdk/client-s3'
import { createImageStorage } from '#/server/image-storage'

const id = '0f8fad5b-d9cb-469f-a165-70867728950e'
const data = Buffer.from('test image bytes')

async function temporaryRoot(run: (root: string) => Promise<void>) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'vcraft-images-'))
  try {
    await run(root)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
}

function fakeS3() {
  const objects = new Map<string, Buffer>()
  const calls: Array<{ name: string; input: Record<string, unknown> }> = []
  let failure: Error | undefined
  const client = new S3Client({ region: 'ap-southeast-1' })
  // Stop before signing/network I/O while exercising the real command objects.
  client.middlewareStack.add(
    (_next, context) =>
      async ({ input }) => {
        const values = input as Record<string, unknown>
        calls.push({ name: context.commandName ?? '', input: values })
        if (failure) throw failure
        const key = String(values.Key)
        if (context.commandName === 'PutObjectCommand') {
          objects.set(key, Buffer.from(values.Body as Buffer))
        } else if (context.commandName === 'DeleteObjectCommand') {
          objects.delete(key)
        } else {
          const bytes = objects.get(key)
          if (!bytes) throw new NoSuchKey({ $metadata: {}, message: 'Missing' })
          return {
            response: {},
            output: {
              $metadata: {},
              Body: { transformToByteArray: async () => bytes },
            },
          }
        }
        return { response: {}, output: { $metadata: {} } }
      },
    { step: 'initialize', name: 'fakeS3' },
  )
  return {
    client,
    objects,
    calls,
    fail: (error: Error) => {
      failure = error
    },
  }
}

describe('image storage', () => {
  it('keeps local development working and rejects traversal', async () => {
    await temporaryRoot(async (root) => {
      const storage = createImageStorage({ UPLOAD_DIR: root })
      await storage.write(id.toUpperCase(), 'large', data)
      assert.deepEqual(await storage.read(id, 'large'), data)
      assert.equal(await storage.read(id, 'thumb'), null)
      await assert.rejects(storage.remove('../other'), /Invalid uploaded image/)
      await storage.remove(id)
      assert.equal(await storage.read(id, 'large'), null)
    })
  })

  it('writes private WebP objects to S3 and reads/removes both variants', async () => {
    await temporaryRoot(async (root) => {
      const fake = fakeS3()
      const storage = createImageStorage(
        {
          UPLOAD_STORAGE: 's3',
          AWS_BUCKET_NAME: 'test-bucket',
          AWS_REGION: 'ap-southeast-1',
          UPLOAD_DIR: root,
        },
        fake.client,
      )
      for (const variant of ['large', 'thumb'] as const) {
        await storage.write(id, variant, data)
        assert.deepEqual(await storage.read(id, variant), data)
      }
      const put = fake.calls[0].input
      assert.equal(put.Bucket, 'test-bucket')
      assert.equal(put.Key, `uploads/${id}/large.webp`)
      assert.equal(put.ContentType, 'image/webp')
      assert.match(String(put.CacheControl), /immutable/)
      assert.equal(put.ACL, undefined)
      await assert.rejects(readFile(path.join(root, id, 'large.webp')), {
        code: 'ENOENT',
      })
      await storage.remove(id)
      assert.equal(fake.objects.size, 0)
      assert.equal(
        fake.calls.filter((call) => call.name === 'DeleteObjectCommand').length,
        2,
      )
      fake.client.destroy()
    })
  })

  it('serves legacy local images only when the S3 object is missing', async () => {
    await temporaryRoot(async (root) => {
      await mkdir(path.join(root, id))
      await writeFile(path.join(root, id, 'large.webp'), data)
      const fake = fakeS3()
      const storage = createImageStorage(
        {
          UPLOAD_STORAGE: 's3',
          AWS_BUCKET_NAME: 'test-bucket',
          AWS_REGION: 'ap-southeast-1',
          UPLOAD_DIR: root,
        },
        fake.client,
      )
      assert.deepEqual(await storage.read(id, 'large'), data)
      assert.equal(await storage.read(id, 'thumb'), null)
      const denied = new S3ServiceException({
        name: 'AccessDenied',
        $fault: 'client',
        $metadata: { httpStatusCode: 403 },
      })
      fake.fail(denied)
      await assert.rejects(storage.read(id, 'large'), { name: 'AccessDenied' })
      await assert.rejects(storage.write(id, 'thumb', data), {
        name: 'AccessDenied',
      })
      await assert.rejects(storage.remove(id), { name: 'AccessDenied' })
      // A failed S3 delete must not delete the legacy local copy.
      assert.deepEqual(await readFile(path.join(root, id, 'large.webp')), data)
      fake.client.destroy()
    })
  })

  it('fails closed on invalid or incomplete storage configuration', () => {
    assert.throws(
      () => createImageStorage({ UPLOAD_STORAGE: 'other' }),
      /UPLOAD_STORAGE/,
    )
    assert.throws(
      () => createImageStorage({ UPLOAD_STORAGE: 's3' }),
      /AWS_BUCKET_NAME/,
    )
    assert.throws(
      () =>
        createImageStorage({ UPLOAD_STORAGE: 's3', AWS_BUCKET_NAME: 'test' }),
      /AWS_REGION/,
    )
  })
})
