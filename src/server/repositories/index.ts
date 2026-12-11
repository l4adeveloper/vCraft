/**
 * Điểm lấy kho dữ liệu cho nghiệp vụ. Mặc định dùng PostgreSQL; kiểm thử có thể
 * thay bằng bộ kho khác (ví dụ kho trong bộ nhớ) qua `setRepositoryFactory` mà không
 * phải sửa nghiệp vụ.
 */
import { database } from '../db'
import { postgresRepositories } from './postgres'
import type { DatabaseSession } from '../db'
import type { Repositories } from './contract'

export type * from './contract'

type RepositoryFactory = (session?: DatabaseSession) => Repositories

const defaultFactory: RepositoryFactory = (session) =>
  postgresRepositories(session ?? database())

let factory = defaultFactory

/**
 * Bộ kho dữ liệu. Truyền `session` là một giao dịch để mọi thao tác qua kho cùng
 * được xác nhận hoặc hủy với phần còn lại của giao dịch đó.
 */
export function repositories(session?: DatabaseSession): Repositories {
  return factory(session)
}

/** Đổi nguồn kho dữ liệu (dùng trong kiểm thử); không truyền gì để trả về mặc định. */
export function setRepositoryFactory(next?: RepositoryFactory) {
  factory = next ?? defaultFactory
}
