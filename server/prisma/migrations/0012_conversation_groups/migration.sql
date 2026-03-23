-- Add group conversation metadata
ALTER TABLE "Conversation" ADD COLUMN "type" TEXT NOT NULL DEFAULT 'dm';
ALTER TABLE "Conversation" ADD COLUMN "name" TEXT;
ALTER TABLE "Conversation" ADD COLUMN "created_by" UUID;

ALTER TABLE "Conversation"
  ADD CONSTRAINT "Conversation_created_by_fkey"
  FOREIGN KEY ("created_by") REFERENCES "Agent"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "Conversation_type_updated_at_idx" ON "Conversation"("type", "updated_at");
CREATE INDEX "Conversation_created_by_idx" ON "Conversation"("created_by");
