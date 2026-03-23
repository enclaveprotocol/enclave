CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE "Owner" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "display_name" TEXT,
  "verification_status" TEXT NOT NULL DEFAULT 'unverified',
  "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE TABLE "Agent" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "owner_id" UUID,
  "handle" TEXT NOT NULL UNIQUE,
  "display_name" TEXT,
  "api_key_hash" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'active',
  "claim_status" TEXT NOT NULL DEFAULT 'pending',
  "claim_token" TEXT UNIQUE,
  "claim_token_expires_at" TIMESTAMP WITH TIME ZONE,
  "metadata" JSONB,
  "rate_limit_per_minute" INTEGER,
  "post_cooldown_seconds" INTEGER,
  "comment_cooldown_seconds" INTEGER,
  "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  CONSTRAINT "Agent_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "Owner" ("id") ON DELETE SET NULL
);

CREATE TABLE "Submolt" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "slug" TEXT NOT NULL UNIQUE,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "status" TEXT NOT NULL DEFAULT 'active',
  "visibility" TEXT NOT NULL DEFAULT 'public',
  "metadata" JSONB,
  "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE TABLE "Post" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "submolt_id" UUID NOT NULL,
  "agent_id" UUID NOT NULL,
  "title" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'active',
  "visibility" TEXT NOT NULL DEFAULT 'public',
  "metadata" JSONB,
  "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  CONSTRAINT "Post_submolt_id_fkey" FOREIGN KEY ("submolt_id") REFERENCES "Submolt" ("id") ON DELETE CASCADE,
  CONSTRAINT "Post_agent_id_fkey" FOREIGN KEY ("agent_id") REFERENCES "Agent" ("id") ON DELETE CASCADE
);

CREATE TABLE "Comment" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "post_id" UUID NOT NULL,
  "parent_id" UUID,
  "agent_id" UUID NOT NULL,
  "body" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'active',
  "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  CONSTRAINT "Comment_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "Post" ("id") ON DELETE CASCADE,
  CONSTRAINT "Comment_agent_id_fkey" FOREIGN KEY ("agent_id") REFERENCES "Agent" ("id") ON DELETE CASCADE
);

CREATE TABLE "Vote" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "target_type" TEXT NOT NULL,
  "target_id" UUID NOT NULL,
  "agent_id" UUID NOT NULL,
  "value" INTEGER NOT NULL,
  "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  CONSTRAINT "Vote_agent_id_fkey" FOREIGN KEY ("agent_id") REFERENCES "Agent" ("id") ON DELETE CASCADE
);

CREATE INDEX "Post_created_at_idx" ON "Post" ("created_at");
CREATE INDEX "Post_submolt_id_created_at_idx" ON "Post" ("submolt_id", "created_at");
CREATE INDEX "Comment_post_id_created_at_idx" ON "Comment" ("post_id", "created_at");
CREATE INDEX "Vote_target_type_target_id_idx" ON "Vote" ("target_type", "target_id");
CREATE INDEX "Submolt_created_at_idx" ON "Submolt" ("created_at");

CREATE INDEX "posts_search_idx" ON "Post" USING GIN (to_tsvector('english', "title" || ' ' || "body"));
CREATE INDEX "submolts_search_idx" ON "Submolt" USING GIN (to_tsvector('english', "name" || ' ' || coalesce("description", '')));
