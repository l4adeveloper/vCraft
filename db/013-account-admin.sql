-- Quản trị tài khoản: thời điểm tạo, lần đăng nhập gần nhất và trạng thái khóa.
-- Tài khoản có từ trước không rõ ngày tạo nên để trống.
ALTER TABLE accounts
  ADD COLUMN created_at TIMESTAMPTZ,
  ADD COLUMN last_sign_in_at TIMESTAMPTZ,
  ADD COLUMN disabled_at TIMESTAMPTZ;
ALTER TABLE accounts ALTER COLUMN created_at SET DEFAULT CURRENT_TIMESTAMP;

-- Nhật ký thao tác của Ban quản lý. Không ràng buộc khóa ngoại để nhật ký còn
-- nguyên khi tài khoản liên quan bị xóa.
CREATE TABLE admin_audit_log (
  id BIGSERIAL PRIMARY KEY,
  actor_email TEXT NOT NULL,
  action TEXT NOT NULL,
  target TEXT,
  detail TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX admin_audit_log_created ON admin_audit_log (created_at DESC, id DESC);
