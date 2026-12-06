-- Chặn biểu mẫu cũ ghi đè số tồn kho đã thay đổi khi khách vừa đặt/hủy đơn.
ALTER TABLE artisan_products ADD COLUMN stock_version INTEGER NOT NULL DEFAULT 0;
