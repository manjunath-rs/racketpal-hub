CREATE TYPE "public"."user_role" AS ENUM('admin', 'player');--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "role" "user_role" DEFAULT 'player' NOT NULL;