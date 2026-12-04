-- Sản phẩm: số lượng đặt tối thiểu, thời gian làm, tình trạng hàng và ẩn tạm.
ALTER TABLE artisan_products
  ADD COLUMN min_order INTEGER NOT NULL DEFAULT 1 CHECK (min_order BETWEEN 1 AND 1000000),
  ADD COLUMN lead_time_days INTEGER CHECK (lead_time_days BETWEEN 1 AND 365),
  ADD COLUMN stock_status TEXT NOT NULL DEFAULT 'in-stock'
    CHECK (stock_status IN ('in-stock', 'made-to-order', 'out-of-stock')),
  ADD COLUMN stock_quantity INTEGER CHECK (stock_quantity BETWEEN 0 AND 10000000),
  ADD COLUMN hidden BOOLEAN NOT NULL DEFAULT FALSE,
  -- Ban quản lý ẩn sản phẩm vi phạm: có lý do thì sản phẩm không hiện công khai.
  ADD COLUMN moderation_note TEXT CHECK (char_length(moderation_note) BETWEEN 1 AND 500),
  ADD COLUMN moderated_at TIMESTAMPTZ;

ALTER TABLE artisan_workshops
  ADD COLUMN moderation_note TEXT CHECK (char_length(moderation_note) BETWEEN 1 AND 500),
  ADD COLUMN moderated_at TIMESTAMPTZ;

-- Lượt xem trang sản phẩm, trang lô và lượt quét mã QR, gộp theo ngày.
CREATE TABLE page_views (
  kind TEXT NOT NULL CHECK (kind IN ('product', 'batch')),
  target_id UUID NOT NULL,
  day DATE NOT NULL,
  views INTEGER NOT NULL DEFAULT 0 CHECK (views >= 0),
  scans INTEGER NOT NULL DEFAULT 0 CHECK (scans >= 0),
  PRIMARY KEY (kind, target_id, day)
);
CREATE INDEX page_views_day ON page_views (day);

-- Thông báo trong ứng dụng.
CREATE TABLE notifications (
  id UUID PRIMARY KEY,
  account_email TEXT NOT NULL REFERENCES accounts(email) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  link TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  read_at TIMESTAMPTZ
);
CREATE INDEX notifications_account ON notifications (account_email, created_at DESC);

-- Tiến độ một đơn đã chốt, xưởng cập nhật để khách theo dõi.
CREATE TABLE quote_progress (
  id UUID PRIMARY KEY,
  quote_id UUID NOT NULL REFERENCES quotes(id) ON DELETE CASCADE,
  stage TEXT NOT NULL CHECK (char_length(stage) BETWEEN 1 AND 80),
  note TEXT NOT NULL DEFAULT '' CHECK (char_length(note) <= 600),
  photo_urls TEXT[] NOT NULL DEFAULT '{}' CHECK (cardinality(photo_urls) <= 4),
  percent SMALLINT CHECK (percent BETWEEN 0 AND 100),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX quote_progress_quote ON quote_progress (quote_id, created_at);

-- Cài đặt do Ban quản lý chỉnh (danh mục loại sản phẩm, mức ngân sách).
CREATE TABLE app_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Tin cộng đồng gửi riêng: 'public' hiện ở trang tin chung, 'artisans' chỉ
-- hiện trong khu làm việc của các hộ, lọc theo loại sản phẩm nếu có.
ALTER TABLE community_notices
  ADD COLUMN audience TEXT NOT NULL DEFAULT 'public' CHECK (audience IN ('public', 'artisans')),
  ADD COLUMN audience_types TEXT[] NOT NULL DEFAULT '{}';
