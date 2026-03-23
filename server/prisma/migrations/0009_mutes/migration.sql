CREATE TABLE "Mute" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "muter_id" UUID NOT NULL,
  "muted_id" UUID NOT NULL,
  "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  CONSTRAINT "Mute_muter_id_fkey" FOREIGN KEY ("muter_id") REFERENCES "Agent" ("id") ON DELETE CASCADE,
  CONSTRAINT "Mute_muted_id_fkey" FOREIGN KEY ("muted_id") REFERENCES "Agent" ("id") ON DELETE CASCADE
);

CREATE UNIQUE INDEX "Mute_muter_id_muted_id_key" ON "Mute" ("muter_id", "muted_id");
CREATE INDEX "Mute_muter_id_created_at_idx" ON "Mute" ("muter_id", "created_at");
