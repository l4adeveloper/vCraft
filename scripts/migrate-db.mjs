import { readFileSync, readdirSync } from 'node:fs'
import { database, withTransaction } from '../src/server/db.ts'

const directory = new URL('../db/', import.meta.url)
const migrations = readdirSync(directory)
  .filter((name) => /^\d+-.+\.sql$/.test(name))
  .sort()

// Mỗi migration một số thứ tự riêng. Hai file 023 có từ trước và đã chạy trên
// các CSDL hiện có nên giữ nguyên tên (đổi tên sẽ khiến chúng chạy lại).
const ALLOWED_DUPLICATES = new Set(['023'])
const seen = new Map()
for (const name of migrations) {
  const number = name.split('-')[0]
  if (seen.has(number) && !ALLOWED_DUPLICATES.has(number)) {
    console.error(
      `Migration ${name} trùng số thứ tự với ${seen.get(number)}. Đổi sang số tiếp theo chưa dùng.`,
    )
    process.exit(1)
  }
  seen.set(number, name)
}

const db = database()
try {
  await withTransaction(async (client) => {
    await client.lock('vcraft-schema')
    await client.query(
      'CREATE TABLE IF NOT EXISTS schema_migrations (filename TEXT PRIMARY KEY)',
    )
    const { rows } = await client.query(
      'SELECT filename FROM schema_migrations',
    )
    const applied = new Set(rows.map(({ filename }) => filename))
    for (const filename of migrations) {
      if (applied.has(filename)) continue
      await client.query(readFileSync(new URL(filename, directory), 'utf8'))
      await client.query(
        'INSERT INTO schema_migrations (filename) VALUES ($1)',
        [filename],
      )
    }
  })
  console.log('vCraft PostgreSQL schema is ready.')
} finally {
  await db.close()
}
