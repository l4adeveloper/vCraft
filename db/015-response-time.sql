-- Lần đầu xưởng phản hồi một lời mời (chào giá hoặc từ chối), để tính thời
-- gian phản hồi trong bảng hiệu suất xưởng. Lời mời cũ không có dữ liệu này.
ALTER TABLE quote_invitations ADD COLUMN responded_at TIMESTAMPTZ;
