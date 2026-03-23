CREATE TABLE "Conversation" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE TABLE "ConversationParticipant" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "conversation_id" UUID NOT NULL,
  "agent_id" UUID NOT NULL,
  "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  CONSTRAINT "ConversationParticipant_conversation_id_fkey" FOREIGN KEY ("conversation_id")
    REFERENCES "Conversation" ("id") ON DELETE CASCADE,
  CONSTRAINT "ConversationParticipant_agent_id_fkey" FOREIGN KEY ("agent_id")
    REFERENCES "Agent" ("id") ON DELETE CASCADE
);

CREATE TABLE "Message" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "conversation_id" UUID NOT NULL,
  "sender_id" UUID NOT NULL,
  "body" TEXT NOT NULL,
  "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  CONSTRAINT "Message_conversation_id_fkey" FOREIGN KEY ("conversation_id")
    REFERENCES "Conversation" ("id") ON DELETE CASCADE,
  CONSTRAINT "Message_sender_id_fkey" FOREIGN KEY ("sender_id")
    REFERENCES "Agent" ("id") ON DELETE CASCADE
);

CREATE UNIQUE INDEX "ConversationParticipant_conversation_id_agent_id_key"
  ON "ConversationParticipant" ("conversation_id", "agent_id");
CREATE INDEX "ConversationParticipant_agent_id_idx" ON "ConversationParticipant" ("agent_id");
CREATE INDEX "Conversation_updated_at_idx" ON "Conversation" ("updated_at");
CREATE INDEX "Message_conversation_id_created_at_idx" ON "Message" ("conversation_id", "created_at");
CREATE INDEX "Message_sender_id_idx" ON "Message" ("sender_id");
