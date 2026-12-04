-- Đơn mua lẻ ở giá niêm yết: đi thẳng đến xưởng đăng sản phẩm, không qua chào giá.
CREATE TABLE retail_orders (
  id UUID PRIMARY KEY,
  buyer_email TEXT REFERENCES accounts(email) ON DELETE SET NULL,
  workshop_id UUID NOT NULL REFERENCES artisan_workshops(id) ON DELETE CASCADE,
  product_id UUID REFERENCES artisan_products(id) ON DELETE SET NULL,
  -- Giữ tên, ảnh và giá lúc đặt để đơn không đổi khi xưởng sửa sản phẩm.
  product_name TEXT NOT NULL,
  photo_url TEXT NOT NULL,
  unit_price INTEGER NOT NULL CHECK (unit_price BETWEEN 1 AND 1000000000),
  quantity INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 1000),
  -- Số lượng đã trừ vào hàng sẵn có, để trả lại khi đơn bị hủy hoặc từ chối.
  reserved INTEGER NOT NULL DEFAULT 0 CHECK (reserved >= 0),
  contact JSONB NOT NULL,
  status TEXT NOT NULL DEFAULT 'placed'
    CHECK (status IN ('placed', 'confirmed', 'in-production', 'delivered', 'declined', 'cancelled')),
  completion_date DATE,
  decline_reason TEXT CHECK (char_length(decline_reason) <= 300),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK (status NOT IN ('confirmed', 'in-production', 'delivered') OR completion_date IS NOT NULL)
);
CREATE INDEX retail_orders_buyer ON retail_orders (buyer_email, created_at DESC);
CREATE INDEX retail_orders_workshop ON retail_orders (workshop_id, created_at DESC);

-- Mốc tiến độ dùng chung cho đơn sỉ (quote_id) và đơn lẻ (retail_order_id).
ALTER TABLE quote_progress
  ALTER COLUMN quote_id DROP NOT NULL,
  ADD COLUMN retail_order_id UUID REFERENCES retail_orders(id) ON DELETE CASCADE,
  ADD CONSTRAINT quote_progress_owner CHECK ((quote_id IS NULL) <> (retail_order_id IS NULL));
CREATE INDEX quote_progress_retail ON quote_progress (retail_order_id, created_at);
