import { PostgresDatabase } from './db/postgres'
import type { Database, DatabaseTransaction } from './db/contract'

export { UniqueConstraintError } from './db/contract'
export type { DatabaseSession } from './db/contract'

let instance: Database | undefined

export function database(): Database {
  if (instance) return instance

  const connectionString = process.env.DATABASE_URL
  if (!connectionString) {
    throw new Error('Set DATABASE_URL to the vCraft PostgreSQL connection URL.')
  }
  instance = new PostgresDatabase(connectionString)
  return instance
}

export async function withTransaction<T>(
  run: (transaction: DatabaseTransaction) => Promise<T>,
) {
  return database().transaction(run)
}
