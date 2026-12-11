/**
 * Dữ liệu của các kho trong bộ nhớ, tổ chức như các bảng của CSDL để kho trong
 * bộ nhớ và kho PostgreSQL nhận cùng một bộ dữ liệu kiểm thử.
 */
import type { BatchMilestone, StockStatus } from '#/lib/artisan'
import type { OwnerState } from '../visibility'

export interface AccountRecord extends OwnerState {
  email: string
  role: 'admin' | 'customer' | 'artisan'
  displayName: string | null
}

export interface WorkshopRecord {
  id: string
  ownerEmail: string
  name: string
  history: string
  photoUrls: Array<string>
  certificates: string
  position: [number, number] | null
  address: string | null
  visitDays: Array<number> | null
  /** Dạng `HH:MM`. */
  opensAt: string | null
  closesAt: string | null
  appointmentOnly: boolean
  productTypes: Array<string>
  experience: string
  moderationNote: string | null
}

export interface ProductRecord {
  id: string
  workshopId: string
  batchId: string
  name: string
  price: number
  photoUrl: string
  productType: string | null
  stockStatus: StockStatus
  hidden: boolean
  moderationNote: string | null
  /** ISO 8601. */
  createdAt: string
}

export interface BatchRecord {
  id: string
  workshopId: string
  code: string
  name: string
  journal: Array<BatchMilestone>
  /** ISO 8601. */
  updatedAt: string
}

export interface NotificationRecord {
  id: string
  email: string
  kind: string
  title: string
  body: string
  link: string | null
  createdAt: Date
  readAt: Date | null
}

export interface MemoryStore {
  accounts: Array<AccountRecord>
  workshops: Array<WorkshopRecord>
  products: Array<ProductRecord>
  batches: Array<BatchRecord>
  notifications: Array<NotificationRecord>
  settings: Map<string, unknown>
}

export function createMemoryStore(
  seed: Partial<Omit<MemoryStore, 'settings'>> = {},
): MemoryStore {
  return {
    accounts: [...(seed.accounts ?? [])],
    workshops: [...(seed.workshops ?? [])],
    products: [...(seed.products ?? [])],
    batches: [...(seed.batches ?? [])],
    notifications: [...(seed.notifications ?? [])],
    settings: new Map(),
  }
}
