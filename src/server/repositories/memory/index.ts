import { MemoryNotificationRepository } from './notifications'
import { MemorySettingRepository } from './settings'
import { createMemoryStore } from './store'
import { MemoryWorkshopRepository } from './workshops'
import type { Repositories } from '../contract'
import type { MemoryStore } from './store'

export { createMemoryStore } from './store'
export type * from './store'

/** Bộ kho dữ liệu trong bộ nhớ, dùng chung một `store`. */
export function memoryRepositories(
  store: MemoryStore = createMemoryStore(),
): Repositories {
  return {
    notifications: new MemoryNotificationRepository(store),
    settings: new MemorySettingRepository(store),
    workshops: new MemoryWorkshopRepository(store),
  }
}
