CREATE TABLE "api_keys" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"prefix" text NOT NULL,
	"allowed_routes" jsonb NOT NULL,
	"spend_micros" bigint NOT NULL,
	"cap_micros" bigint NOT NULL,
	"last_used" text NOT NULL,
	"zero_retention" boolean NOT NULL,
	"created_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "combo_steps" (
	"combo_id" text NOT NULL,
	"position" integer NOT NULL,
	"model_id" text NOT NULL,
	"role" text NOT NULL,
	"trigger" text NOT NULL,
	"rate_micros" bigint NOT NULL,
	"cache" text NOT NULL,
	"share" double precision NOT NULL,
	CONSTRAINT "combo_steps_combo_id_position_pk" PRIMARY KEY("combo_id","position")
);
--> statement-breakpoint
CREATE TABLE "combos" (
	"id" text PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"status" text NOT NULL,
	"description" text NOT NULL,
	"volume_per_week" integer NOT NULL,
	"cache_hit_pct" double precision NOT NULL,
	"avg_discount_pct" double precision NOT NULL,
	"active_requests" integer NOT NULL,
	"avg_ttft_ms" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ledger_entries" (
	"id" text PRIMARY KEY NOT NULL,
	"date" text NOT NULL,
	"type" text NOT NULL,
	"rail" text NOT NULL,
	"reference" text NOT NULL,
	"tx_hash" text NOT NULL,
	"tokens" integer NOT NULL,
	"amount_micros" bigint NOT NULL,
	"balance_after_micros" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "policy_rows" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"scope" text NOT NULL,
	"action" text NOT NULL,
	"status" text NOT NULL,
	"detail" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pops" (
	"code" text PRIMARY KEY NOT NULL,
	"city" text NOT NULL,
	"region" text NOT NULL,
	"p99_ms" double precision NOT NULL,
	"uptime_pct" double precision NOT NULL,
	"uptime_90" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "publisher_nodes" (
	"id" text PRIMARY KEY NOT NULL,
	"alias" text NOT NULL,
	"region" text NOT NULL,
	"pop" text NOT NULL,
	"models" jsonb NOT NULL,
	"rate_micros" bigint NOT NULL,
	"ttft_ms" integer NOT NULL,
	"earned_24h_micros" bigint NOT NULL,
	"health_pct" double precision NOT NULL,
	"active" boolean NOT NULL
);
--> statement-breakpoint
CREATE TABLE "status_regions" (
	"pop" text PRIMARY KEY NOT NULL,
	"city" text NOT NULL,
	"uptime_pct" double precision NOT NULL,
	"pool_nodes" integer NOT NULL,
	"median_ttft_ms" integer NOT NULL,
	"p99_ms" double precision NOT NULL,
	"spark" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "traces" (
	"id" text PRIMARY KEY NOT NULL,
	"time" text NOT NULL,
	"route" text NOT NULL,
	"model_id" text NOT NULL,
	"pop" text NOT NULL,
	"ttft_ms" integer NOT NULL,
	"tokens_in" integer NOT NULL,
	"tokens_out" integer NOT NULL,
	"cost_micros" bigint NOT NULL,
	"status" text NOT NULL,
	"note" text
);
--> statement-breakpoint
ALTER TABLE "models" ALTER COLUMN "pool_in_micros" SET DATA TYPE bigint;--> statement-breakpoint
ALTER TABLE "models" ALTER COLUMN "pool_out_micros" SET DATA TYPE bigint;--> statement-breakpoint
ALTER TABLE "models" ALTER COLUMN "list_in_micros" SET DATA TYPE bigint;--> statement-breakpoint
ALTER TABLE "models" ALTER COLUMN "list_out_micros" SET DATA TYPE bigint;--> statement-breakpoint
ALTER TABLE "combo_steps" ADD CONSTRAINT "combo_steps_combo_id_combos_id_fk" FOREIGN KEY ("combo_id") REFERENCES "public"."combos"("id") ON DELETE cascade ON UPDATE no action;