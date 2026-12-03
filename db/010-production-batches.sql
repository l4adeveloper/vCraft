-- Lô sản xuất: mỗi lô có một mảng mốc (công đoạn, ngày, ghi chú, ảnh minh chứng)
-- và một mã công khai dùng cho mã QR. Sản phẩm cùng lô dùng chung nhật ký và QR.
CREATE TABLE production_batches (
  id UUID PRIMARY KEY,
  workshop_id UUID NOT NULL REFERENCES artisan_workshops(id) ON DELETE CASCADE,
  code TEXT NOT NULL UNIQUE CHECK (code ~ '^LO-[0-9A-HJKMNP-TV-Z]{8}$'),
  name TEXT NOT NULL CHECK (char_length(name) BETWEEN 2 AND 120),
  journal JSONB NOT NULL CHECK (
    jsonb_typeof(journal) = 'array' AND jsonb_array_length(journal) BETWEEN 1 AND 12
  ),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX production_batches_workshop ON production_batches (workshop_id, created_at DESC);

ALTER TABLE artisan_products
  ADD COLUMN batch_id UUID REFERENCES production_batches(id) ON DELETE RESTRICT;

-- Chuyển nhật ký của mỗi sản phẩm đã đăng sang một lô riêng. Nhật ký cũ có đúng
-- bốn mục theo thứ tự công đoạn gốm và không có ảnh.
WITH moved AS MATERIALIZED (
  SELECT p.id AS product_id, gen_random_uuid() AS batch_id, p.workshop_id, p.name,
         p.created_at,
         (SELECT jsonb_agg(jsonb_build_object(
                   'stage', stage.label,
                   'date', entry.value->>'date',
                   'note', COALESCE(entry.value->>'note', ''),
                   'photoUrls', '[]'::jsonb
                 ) ORDER BY entry.position)
          FROM jsonb_array_elements(p.journal) WITH ORDINALITY AS entry(value, position)
          JOIN (VALUES (1, 'Nhào đất'), (2, 'Vuốt tạo hình'), (3, 'Nung gốm'), (4, 'Hoàn thiện'))
            AS stage(position, label) ON stage.position = entry.position) AS journal
  FROM artisan_products p
),
inserted AS (
  INSERT INTO production_batches (id, workshop_id, code, name, journal, created_at, updated_at)
  SELECT batch_id, workshop_id,
         'LO-' || upper(left(replace(batch_id::text, '-', ''), 8)),
         left('Lô ' || name, 120), journal, created_at, created_at
  FROM moved
)
UPDATE artisan_products p SET batch_id = moved.batch_id
FROM moved WHERE p.id = moved.product_id;

ALTER TABLE artisan_products
  ALTER COLUMN batch_id SET NOT NULL,
  DROP COLUMN journal;
CREATE INDEX artisan_products_batch ON artisan_products (batch_id);
