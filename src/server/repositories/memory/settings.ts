import type { SettingRepository } from '../contract'
import type { MemoryStore } from './store'

export class MemorySettingRepository implements SettingRepository {
  constructor(private readonly store: MemoryStore) {}

  async get<T>(key: string) {
    const value = this.store.settings.get(key)
    // Sao chép như khi đọc JSON từ CSDL, để người gọi sửa không ảnh hưởng dữ liệu đã lưu.
    return value === undefined ? null : (structuredClone(value) as T)
  }

  async set(key: string, value: unknown) {
    this.store.settings.set(key, structuredClone(value))
  }
}
