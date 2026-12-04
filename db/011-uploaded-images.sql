-- Ảnh do nghệ nhân tải lên. Tệp nằm trên đĩa (UPLOAD_DIR/<id>/large.webp và
-- thumb.webp); bảng này ghi chủ sở hữu, kích thước và dùng để giới hạn số lần tải.
CREATE TABLE uploaded_images (
  id UUID PRIMARY KEY,
  owner_email TEXT NOT NULL REFERENCES accounts(email) ON DELETE CASCADE,
  width INTEGER NOT NULL CHECK (width > 0),
  height INTEGER NOT NULL CHECK (height > 0),
  bytes INTEGER NOT NULL CHECK (bytes > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX uploaded_images_owner ON uploaded_images (owner_email, created_at DESC);
