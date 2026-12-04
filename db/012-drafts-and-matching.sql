-- Bản nháp yêu cầu báo giá được lưu trên máy chủ (trạng thái 'draft'):
-- chưa có lời mời nào và chưa được chấp nhận.
ALTER TABLE quotes DROP CONSTRAINT quotes_flow_state_check;
ALTER TABLE quotes ADD CONSTRAINT quotes_flow_state_check CHECK (
  (flow_state IS NULL AND accepted_invitation_id IS NULL)
  OR (flow_state IS NOT NULL AND (
    (flow_state IN ('draft', 'sent', 'bidding') AND accepted_invitation_id IS NULL)
    OR (flow_state IN ('accepted', 'in-production', 'delivered') AND accepted_invitation_id IS NOT NULL)
  ))
);

-- Năng lực của xưởng, dùng để gửi yêu cầu đến các hộ phù hợp.
ALTER TABLE artisan_workshops
  ADD COLUMN product_types TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN experience TEXT NOT NULL DEFAULT '' CHECK (char_length(experience) <= 300);

-- Phân loại sản phẩm; sản phẩm đăng trước bản này chưa có phân loại.
ALTER TABLE artisan_products ADD COLUMN product_type TEXT;
CREATE INDEX artisan_products_type ON artisan_products (product_type);
