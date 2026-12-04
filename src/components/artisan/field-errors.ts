import { createContext } from 'react'
import type { WorkspaceErrors } from './workspace-validation'

/** Lỗi kiểm tra của form khu nghệ nhân, theo tên trường. */
export const FieldErrors = createContext<WorkspaceErrors>({})

/** Sự kiện ô tải ảnh phát ra khi danh sách ảnh đổi hoặc tải xong. */
export const UPLOADER_CHANGE = 'vcraft-uploader-change'
