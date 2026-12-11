import type { DatabaseSession } from '../../db'
import type { SettingRepository } from '../contract'

export class PostgresSettingRepository implements SettingRepository {
  constructor(private readonly db: DatabaseSession) {}

  async get<T>(key: string) {
    const { rows } = await this.db.query<{ value: T }>(
      'SELECT value FROM app_settings WHERE key = $1',
      [key],
    )
    return rows.at(0)?.value ?? null
  }

  async set(key: string, value: unknown) {
    await this.db.query(
      `INSERT INTO app_settings (key, value) VALUES ($1, $2)
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = CURRENT_TIMESTAMP`,
      [key, JSON.stringify(value)],
    )
  }
}
