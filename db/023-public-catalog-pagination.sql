-- Lấy các trang sản phẩm công khai theo thứ tự mới nhất và theo phân loại.
CREATE INDEX artisan_products_public_recent
  ON artisan_products (created_at DESC, id DESC)
  WHERE NOT hidden AND moderation_note IS NULL;

CREATE INDEX artisan_products_public_type_recent
  ON artisan_products (product_type, created_at DESC, id DESC)
  WHERE NOT hidden AND moderation_note IS NULL;
