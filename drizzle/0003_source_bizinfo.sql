ALTER TYPE "public"."source" ADD VALUE IF NOT EXISTS 'bizinfo' BEFORE 'manual';--> statement-breakpoint
ALTER TABLE "notice" ADD COLUMN IF NOT EXISTS "targets" text[] DEFAULT '{}' NOT NULL;