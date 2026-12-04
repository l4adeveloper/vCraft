export const NOTICE_CATEGORIES = {
  materials: 'Giá nguyên vật liệu',
  outage: 'Lịch cúp điện',
  policy: 'Chính sách hỗ trợ',
} as const

export const NOTICE_AUDIENCES = {
  public: 'Mọi người (trang tin công khai)',
  artisans: 'Chỉ các hộ làm nghề (trong khu làm việc)',
} as const
export type NoticeAudience = keyof typeof NOTICE_AUDIENCES

export interface CommunityNotice {
  id: string
  title: string
  category: keyof typeof NOTICE_CATEGORIES
  body: string
  publishedAt: string | null
  version: number
  audience: NoticeAudience
  /** Gửi riêng cho hộ nhận làm các loại này; rỗng là mọi hộ. */
  audienceTypes: Array<string>
}
