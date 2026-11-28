ALTER TABLE "gateway_provider_accounts" ADD COLUMN "refresh_token" text;--> statement-breakpoint
ALTER TABLE "gateway_provider_accounts" ADD COLUMN "expires_at" timestamp with time zone;