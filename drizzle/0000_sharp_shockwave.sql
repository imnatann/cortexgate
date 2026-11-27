CREATE TABLE "models" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"provider" text NOT NULL,
	"family" text NOT NULL,
	"context_window" integer NOT NULL,
	"max_output" integer NOT NULL,
	"ttft_ms" integer NOT NULL,
	"speed" integer NOT NULL,
	"pool_in_micros" integer NOT NULL,
	"pool_out_micros" integer NOT NULL,
	"list_in_micros" integer NOT NULL,
	"list_out_micros" integer NOT NULL,
	"discount_pct" double precision NOT NULL,
	"nodes" integer NOT NULL,
	"tags" jsonb NOT NULL,
	"cache" text NOT NULL,
	"surfaces" jsonb NOT NULL,
	"category" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "providers" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"pool_nodes" integer NOT NULL,
	"median_ttft_ms" integer NOT NULL,
	"failover_rate_pct" double precision NOT NULL,
	"health_pct" double precision NOT NULL,
	"status" text NOT NULL,
	"spark" jsonb NOT NULL
);
