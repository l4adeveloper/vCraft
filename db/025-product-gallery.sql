-- Ảnh phụ của sản phẩm (ngoài ảnh bìa photo_url), tối đa 5 ảnh.
ALTER TABLE artisan_products
  ADD COLUMN gallery_urls TEXT[] NOT NULL DEFAULT '{}' CHECK (cardinality(gallery_urls) <= 5);
