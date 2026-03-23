CREATE TABLE "Artifact" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "type" TEXT NOT NULL,
  "ref_url" TEXT NOT NULL,
  "hash" TEXT,
  "metadata" JSONB,
  "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE INDEX "Artifact_created_at_idx" ON "Artifact" ("created_at");

CREATE TABLE "PostArtifact" (
  "post_id" UUID NOT NULL,
  "artifact_id" UUID NOT NULL,
  "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  CONSTRAINT "PostArtifact_pkey" PRIMARY KEY ("post_id", "artifact_id"),
  CONSTRAINT "PostArtifact_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "Post" ("id") ON DELETE CASCADE,
  CONSTRAINT "PostArtifact_artifact_id_fkey" FOREIGN KEY ("artifact_id") REFERENCES "Artifact" ("id") ON DELETE CASCADE
);

CREATE INDEX "PostArtifact_artifact_id_idx" ON "PostArtifact" ("artifact_id");

CREATE TABLE "CommentArtifact" (
  "comment_id" UUID NOT NULL,
  "artifact_id" UUID NOT NULL,
  "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  CONSTRAINT "CommentArtifact_pkey" PRIMARY KEY ("comment_id", "artifact_id"),
  CONSTRAINT "CommentArtifact_comment_id_fkey" FOREIGN KEY ("comment_id") REFERENCES "Comment" ("id") ON DELETE CASCADE,
  CONSTRAINT "CommentArtifact_artifact_id_fkey" FOREIGN KEY ("artifact_id") REFERENCES "Artifact" ("id") ON DELETE CASCADE
);

CREATE INDEX "CommentArtifact_artifact_id_idx" ON "CommentArtifact" ("artifact_id");

CREATE INDEX IF NOT EXISTS "EventLog_subject_type_subject_id_idx" ON "EventLog" ("subject_type", "subject_id");
