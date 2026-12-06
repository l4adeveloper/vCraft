-- Email đăng nhập có thể thay đổi, các liên kết đến tài khoản đi theo email mới.
-- CSDL cũ có thể giữ tên khóa ngoại trước hoặc sau khi đổi tên cột.
ALTER TABLE sessions
  DROP CONSTRAINT IF EXISTS sessions_admin_email_fkey,
  DROP CONSTRAINT IF EXISTS sessions_account_email_fkey,
  ADD CONSTRAINT sessions_account_email_fkey
    FOREIGN KEY (account_email) REFERENCES accounts(email) ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE artisan_workshops
  DROP CONSTRAINT artisan_workshops_account_email_fkey,
  ADD FOREIGN KEY (account_email) REFERENCES accounts(email) ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE quotes
  DROP CONSTRAINT quotes_buyer_email_fkey,
  ADD FOREIGN KEY (buyer_email) REFERENCES accounts(email) ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE quote_invitations
  DROP CONSTRAINT quote_invitations_artisan_email_fkey,
  ADD FOREIGN KEY (artisan_email) REFERENCES accounts(email) ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE uploaded_images
  DROP CONSTRAINT uploaded_images_owner_email_fkey,
  ADD FOREIGN KEY (owner_email) REFERENCES accounts(email) ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE notifications
  DROP CONSTRAINT notifications_account_email_fkey,
  ADD FOREIGN KEY (account_email) REFERENCES accounts(email) ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE retail_orders
  DROP CONSTRAINT retail_orders_buyer_email_fkey,
  ADD FOREIGN KEY (buyer_email) REFERENCES accounts(email) ON DELETE SET NULL ON UPDATE CASCADE;
