ALTER TABLE "combos" ADD COLUMN "sticky_cache" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "combos" ADD COLUMN "reasoning" text DEFAULT 'medium' NOT NULL;--> statement-breakpoint
ALTER TABLE "combos" ADD COLUMN "price_ceiling_micros" bigint DEFAULT 1000000 NOT NULL;--> statement-breakpoint
ALTER TABLE "combos" ADD COLUMN "hedge_ms" integer DEFAULT 900 NOT NULL;