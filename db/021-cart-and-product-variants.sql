-- Mỗi bộ/phiên bản là một mặt hàng có giá và tồn kho độc lập.
CREATE TABLE artisan_product_variants (
  id UUID PRIMARY KEY,
  product_id UUID NOT NULL REFERENCES artisan_products(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(name) BETWEEN 1 AND 100),
  price INTEGER NOT NULL CHECK (price BETWEEN 1 AND 1000000000),
  stock_status TEXT NOT NULL CHECK (stock_status IN ('in-stock', 'made-to-order', 'out-of-stock')),
  stock_quantity INTEGER CHECK (stock_quantity BETWEEN 0 AND 10000000),
  position INTEGER NOT NULL DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  CHECK (stock_status <> 'in-stock' OR stock_quantity IS NOT NULL)
);
CREATE INDEX product_variants_product ON artisan_product_variants(product_id, position);

-- Một lần checkout có nhiều dòng đơn, từng dòng vẫn do xưởng phụ trách giao.
CREATE TABLE retail_checkouts (
  id UUID PRIMARY KEY,
  buyer_email TEXT REFERENCES accounts(email) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
ALTER TABLE retail_orders
  ADD COLUMN checkout_id UUID REFERENCES retail_checkouts(id) ON DELETE SET NULL,
  ADD COLUMN variant_id UUID REFERENCES artisan_product_variants(id) ON DELETE SET NULL,
  ADD COLUMN variant_name TEXT;
CREATE INDEX retail_orders_checkout ON retail_orders(checkout_id);
