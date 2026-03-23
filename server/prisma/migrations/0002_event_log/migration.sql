ALTER TABLE "Owner" ADD COLUMN "is_admin" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "EventLog" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "type" TEXT NOT NULL,
  "actor_agent_id" UUID,
  "subject_type" TEXT NOT NULL,
  "subject_id" UUID NOT NULL,
  "payload" JSONB,
  "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE "EventLog"
  ADD CONSTRAINT "EventLog_actor_agent_id_fkey"
  FOREIGN KEY ("actor_agent_id") REFERENCES "Agent" ("id") ON DELETE SET NULL;

CREATE INDEX "EventLog_created_at_idx" ON "EventLog" ("created_at");
CREATE INDEX "EventLog_subject_idx" ON "EventLog" ("subject_type", "subject_id");
