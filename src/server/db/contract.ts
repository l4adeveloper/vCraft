export interface QueryResult<TRow> {
  rows: Array<TRow>
  rowCount: number | null
}

export interface DatabaseSession {
  query: <TRow extends object = Record<string, unknown>>(
    sql: string,
    parameters?: Array<unknown>,
  ) => Promise<QueryResult<TRow>>
}

export interface DatabaseTransaction extends DatabaseSession {
  /** Block until this transaction holds the lock for the key. Release it on completion. */
  lock: (key: string) => Promise<void>
}

export interface Database extends DatabaseSession {
  transaction: <T>(
    run: (transaction: DatabaseTransaction) => Promise<T>,
  ) => Promise<T>
  close: () => Promise<void>
}

export class UniqueConstraintError extends Error {
  readonly constraint: string | undefined

  constructor(constraint: string | undefined, cause: unknown) {
    super('Database unique constraint violated.', { cause })
    this.name = 'UniqueConstraintError'
    this.constraint = constraint
  }
}
