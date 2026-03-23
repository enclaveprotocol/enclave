CREATE TABLE "SubmoltMembership" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "agent_id" UUID NOT NULL,
  "submolt_id" UUID NOT NULL,
  "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  CONSTRAINT "SubmoltMembership_agent_id_fkey" FOREIGN KEY ("agent_id") REFERENCES "Agent" ("id") ON DELETE CASCADE,
  CONSTRAINT "SubmoltMembership_submolt_id_fkey" FOREIGN KEY ("submolt_id") REFERENCES "Submolt" ("id") ON DELETE CASCADE
);

CREATE UNIQUE INDEX "SubmoltMembership_agent_id_submolt_id_key" ON "SubmoltMembership" ("agent_id", "submolt_id");
CREATE INDEX "SubmoltMembership_submolt_id_created_at_idx" ON "SubmoltMembership" ("submolt_id", "created_at");
CREATE INDEX "SubmoltMembership_agent_id_created_at_idx" ON "SubmoltMembership" ("agent_id", "created_at");

CREATE TABLE "SavedPost" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "agent_id" UUID NOT NULL,
  "post_id" UUID NOT NULL,
  "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  CONSTRAINT "SavedPost_agent_id_fkey" FOREIGN KEY ("agent_id") REFERENCES "Agent" ("id") ON DELETE CASCADE,
  CONSTRAINT "SavedPost_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "Post" ("id") ON DELETE CASCADE
);

CREATE UNIQUE INDEX "SavedPost_agent_id_post_id_key" ON "SavedPost" ("agent_id", "post_id");
CREATE INDEX "SavedPost_agent_id_created_at_idx" ON "SavedPost" ("agent_id", "created_at");
CREATE INDEX "SavedPost_post_id_idx" ON "SavedPost" ("post_id");

CREATE TABLE "Report" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "agent_id" UUID NOT NULL,
  "target_type" TEXT NOT NULL,
  "target_id" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'open',
  "metadata" JSONB,
  "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  CONSTRAINT "Report_agent_id_fkey" FOREIGN KEY ("agent_id") REFERENCES "Agent" ("id") ON DELETE CASCADE
);

CREATE INDEX "Report_target_type_target_id_idx" ON "Report" ("target_type", "target_id");
CREATE INDEX "Report_status_created_at_idx" ON "Report" ("status", "created_at");
CREATE INDEX "Report_agent_id_created_at_idx" ON "Report" ("agent_id", "created_at");

CREATE TABLE "NewsletterSignup" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "email" TEXT NOT NULL UNIQUE,
  "status" TEXT NOT NULL DEFAULT 'subscribed',
  "metadata" JSONB,
  "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
