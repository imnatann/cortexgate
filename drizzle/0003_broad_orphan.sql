CREATE TABLE "gateway_provider_accounts" (
	"id" text PRIMARY KEY NOT NULL,
	"provider_id" text NOT NULL,
	"label" text NOT NULL,
	"credential" text NOT NULL,
	"status" text NOT NULL,
	"plan" text NOT NULL,
	"usage_note" text NOT NULL,
	"earnings_micros" bigint NOT NULL,
	"last_checked" text NOT NULL,
	"created_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "gateway_provider_models" (
	"provider_id" text NOT NULL,
	"model_id" text NOT NULL,
	"serving" boolean DEFAULT true NOT NULL,
	"ask_pct" double precision DEFAULT 88 NOT NULL,
	"market_in_micros" bigint NOT NULL,
	"market_out_micros" bigint NOT NULL,
	"earnings_micros" bigint NOT NULL,
	"requests" integer NOT NULL,
	"tokens" integer NOT NULL,
	"cached_tokens" integer NOT NULL,
	CONSTRAINT "gateway_provider_models_provider_id_model_id_pk" PRIMARY KEY("provider_id","model_id")
);
--> statement-breakpoint
CREATE TABLE "gateway_providers" (
	"id" text PRIMARY KEY NOT NULL,
	"label" text NOT NULL,
	"protocol" text NOT NULL,
	"base_url" text NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"ask_pct" double precision DEFAULT 88 NOT NULL,
	"max_concurrent" integer DEFAULT 4 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "gateway_provider_accounts" ADD CONSTRAINT "gateway_provider_accounts_provider_id_gateway_providers_id_fk" FOREIGN KEY ("provider_id") REFERENCES "public"."gateway_providers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gateway_provider_models" ADD CONSTRAINT "gateway_provider_models_provider_id_gateway_providers_id_fk" FOREIGN KEY ("provider_id") REFERENCES "public"."gateway_providers"("id") ON DELETE cascade ON UPDATE no action;