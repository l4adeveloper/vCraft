/**
 * Đoạn SQL dùng chung cho các truy vấn trang công khai, để mọi nơi cùng một
 * quy tắc "được hiện công khai" và cùng một dạng dữ liệu giờ đón khách.
 */

/** Xưởng hiện công khai: chủ đã được duyệt, không bị khóa, xưởng không bị ẩn. Cần alias `a`, `w`. */
export const PUBLIC_OWNER = `a.artisan_status = 'approved' AND a.disabled_at IS NULL AND w.moderation_note IS NULL`
/** Sản phẩm hiện công khai: xưởng không tạm ẩn và Ban quản lý không ẩn. Cần alias `p`. */
export const VISIBLE_PRODUCT = `NOT p.hidden AND p.moderation_note IS NULL`

/** Giờ đón khách của xưởng `w` dạng JSON, hoặc NULL nếu xưởng chưa khai. */
export const OPENING_HOURS_FIELDS = `CASE WHEN w.visit_days IS NOT NULL OR w.appointment_only
  THEN jsonb_build_object(
    'days', COALESCE(w.visit_days, '{}'::SMALLINT[]),
    'opensAt', LEFT(w.opens_at::text, 5),
    'closesAt', LEFT(w.closes_at::text, 5),
    'appointmentOnly', w.appointment_only
  ) END AS "openingHours"`
