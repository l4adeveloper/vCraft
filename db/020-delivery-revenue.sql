-- Ghi thời điểm giao thực tế cho đơn mới. Không tự đoán ngày giao của đơn cũ.
ALTER TABLE quotes
  ADD COLUMN delivered_at TIMESTAMPTZ,
  ADD CONSTRAINT quotes_delivery_state CHECK (
    delivered_at IS NULL OR COALESCE(flow_state = 'delivered', status = 'completed')
  );
ALTER TABLE retail_orders
  ADD COLUMN delivered_at TIMESTAMPTZ,
  ADD CONSTRAINT retail_orders_delivery_state CHECK (
    delivered_at IS NULL OR status = 'delivered'
  );
CREATE INDEX quotes_delivered_at ON quotes (delivered_at) WHERE flow_state = 'delivered';
CREATE INDEX retail_orders_delivered_at ON retail_orders (delivered_at) WHERE status = 'delivered';
