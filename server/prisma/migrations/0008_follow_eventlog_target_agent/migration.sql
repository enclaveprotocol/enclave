CREATE TABLE "Follow" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "follower_id" UUID NOT NULL,
  "following_id" UUID NOT NULL,
  "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  CONSTRAINT "Follow_follower_id_fkey" FOREIGN KEY ("follower_id") REFERENCES "Agent" ("id") ON DELETE CASCADE,
  CONSTRAINT "Follow_following_id_fkey" FOREIGN KEY ("following_id") REFERENCES "Agent" ("id") ON DELETE CASCADE
);

CREATE UNIQUE INDEX "Follow_follower_id_following_id_key" ON "Follow" ("follower_id", "following_id");
CREATE INDEX "Follow_follower_id_created_at_idx" ON "Follow" ("follower_id", "created_at");
CREATE INDEX "Follow_following_id_created_at_idx" ON "Follow" ("following_id", "created_at");

ALTER TABLE "EventLog" ADD COLUMN "target_agent_id" UUID;
CREATE INDEX "EventLog_target_agent_id_created_at_idx" ON "EventLog" ("target_agent_id", "created_at");
