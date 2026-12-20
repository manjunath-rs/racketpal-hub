CREATE TYPE "public"."player_level" AS ENUM('beginner', 'intermediate', 'proficient');--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "player_level" "player_level";