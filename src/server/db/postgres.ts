import pg from 'pg'
import { UniqueConstraintError } from './contract'
import type { Database, DatabaseTransaction, QueryResult } from './contract'
import type { Pool, PoolClient } from 'pg'

async function executeQuery<TRow extends object>(
  connection: Pick<PoolClient, 'query'>,
  sql: string,
  parameters?: Array<unknown>,
): Promise<QueryResult<TRow>> {
  try {
    const result = await connection.query<TRow>(sql, parameters)
    // For migration scripts with several statements, expose the final result.
    const last = Array.isArray(result) ? result.at(-1) : result
    return { rows: last?.rows ?? [], rowCount: last?.rowCount ?? null }
  } catch (error) {
    if (error instanceof pg.DatabaseError && error.code === '23505') {
      throw new UniqueConstraintError(error.constraint, error)
    }
    throw error
  }
}

export class PostgresDatabase implements Database {
  private readonly pool: Pool

  constructor(connectionString: string) {
    this.pool = new pg.Pool({ connectionString, connectionTimeoutMillis: 5000 })
    this.pool.on('error', (error) => {
      console.error('PostgreSQL idle connection failed:', error.message)
    })
  }

  query<TRow extends object = Record<string, unknown>>(
    sql: string,
    parameters?: Array<unknown>,
  ) {
    return executeQuery<TRow>(this.pool, sql, parameters)
  }

  async transaction<T>(run: (transaction: DatabaseTransaction) => Promise<T>) {
    const client = await this.pool.connect()
    let discard = false
    try {
      await client.query('BEGIN')
      const result = await run({
        query: (sql, parameters) => executeQuery(client, sql, parameters),
        async lock(key) {
          await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
            key,
          ])
        },
      })
      await executeQuery(client, 'COMMIT')
      return result
    } catch (error) {
      try {
        await client.query('ROLLBACK')
      } catch {
        discard = true
      }
      throw error
    } finally {
      client.release(discard)
    }
  }

  close() {
    return this.pool.end()
  }
}
