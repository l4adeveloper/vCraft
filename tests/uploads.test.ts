import assert from 'node:assert/strict'
import { mkdtemp, readdir, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { it } from 'node:test'
import sharp from 'sharp'
import { database } from '#/server/db'
import { imageStorage } from '#/server/image-storage'
import { readUploadedImage, saveUploadedImage } from '#/server/uploads'
import type { ImageVariant } from '#/lib/images'

it('normalizes uploads, keeps URLs stable, and cleans up failed writes/inserts', async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'vcraft-upload-'))
  const previous = { ...process.env }
  process.env.DATABASE_URL = 'postgresql://unused:unused@127.0.0.1:1/unused'
  process.env.UPLOAD_STORAGE = 'local'
  process.env.UPLOAD_DIR = root
  const db = database()
  let insertFailure = false
  t.mock.method(db, 'query', async <TRow extends object>(sql: string) => {
    if (sql.includes('INSERT') && insertFailure)
      throw new Error('Insert failed')
    return {
      rows: (sql.includes('SELECT') ? [{ count: 0 }] : []) as Array<TRow>,
      rowCount: 1,
    }
  })
  try {
    const input = await sharp({
      create: { width: 1800, height: 900, channels: 3, background: '#abcdef' },
    })
      .png()
      .toBuffer()
    const file = new File([new Uint8Array(input)], 'example.png', {
      type: 'image/png',
    })
    const result = await saveUploadedImage('test@example.com', file)
    assert.equal(result.status, 200)
    assert.deepEqual([result.width, result.height], [1600, 800])
    assert.match(result.url, /^\/images\/[0-9a-f-]+\/large\.webp$/)
    const id = result.url.split('/')[2]
    for (const [variant, width] of [
      ['large', 1600],
      ['thumb', 480],
    ] as const) {
      const bytes = await readUploadedImage(id, `${variant}.webp`)
      assert.ok(bytes)
      const metadata = await sharp(bytes).metadata()
      assert.equal(metadata.format, 'webp')
      assert.equal(metadata.width, width)
    }
    assert.equal(await readUploadedImage('../bad', 'large.webp'), null)
    assert.equal(await readUploadedImage(id, '../../secret'), null)
    await imageStorage().remove(id)

    insertFailure = true
    await assert.rejects(
      saveUploadedImage('test@example.com', file),
      /Insert failed/,
    )
    assert.deepEqual(await readdir(root), [])
    insertFailure = false

    // Simulate a failed thumbnail after the large image has already been saved.
    const storage = imageStorage()
    const originalWrite = storage.write.bind(storage)
    const writeMock = t.mock.method(
      storage,
      'write',
      async (imageId: string, variant: ImageVariant, bytes: Buffer) => {
        if (variant === 'thumb') throw new Error('Thumbnail write failed')
        await originalWrite(imageId, variant, bytes)
      },
    )
    await assert.rejects(
      saveUploadedImage('test@example.com', file),
      /Thumbnail write failed/,
    )
    assert.deepEqual(await readdir(root), [])
    writeMock.mock.restore()
  } finally {
    await db.close()
    await rm(root, { recursive: true, force: true })
    process.env = previous
  }
})
