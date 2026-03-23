-- Add full-text index for comment content search
CREATE INDEX IF NOT EXISTS comments_search_idx
ON "Comment" USING GIN (to_tsvector('english', body));
