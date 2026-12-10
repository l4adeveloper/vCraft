import { PostgresNotificationRepository } from './notifications'
import { PostgresSettingRepository } from './settings'
import { PostgresWorkshopRepository } from './workshops'
import type { DatabaseSession } from '../../db'
import type { Repositories } from '../contract'

/** Bộ kho dữ liệu PostgreSQL trên một kết nối hoặc một giao dịch. */
export function postgresRepositories(session: DatabaseSession): Repositories {
  return {
    notifications: new PostgresNotificationRepository(session),
    settings: new PostgresSettingRepository(session),
    workshops: new PostgresWorkshopRepository(session),
  }
}
