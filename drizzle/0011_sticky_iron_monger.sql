CREATE TABLE "audit_logs" (
	"id" text PRIMARY KEY NOT NULL,
	"actor_user_id" text NOT NULL,
	"actor_email" text NOT NULL,
	"actor_role" text NOT NULL,
	"action" text NOT NULL,
	"target_type" text NOT NULL,
	"target_id" text NOT NULL,
	"detail" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "egress_ips" (
	"id" text PRIMARY KEY NOT NULL,
	"label" text NOT NULL,
	"ip_address" text NOT NULL,
	"region" text NOT NULL,
	"mode" text DEFAULT 'proxy_url' NOT NULL,
	"proxy_url_sealed" text,
	"max_accounts_global" integer DEFAULT 10 NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"health_status" text DEFAULT 'healthy' NOT NULL,
	"last_latency_ms" integer,
	"last_checked_at" text,
	"notes" text DEFAULT '' NOT NULL,
	"created_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ticket_messages" (
	"id" text PRIMARY KEY NOT NULL,
	"ticket_id" text NOT NULL,
	"author_id" text NOT NULL,
	"author_role" text NOT NULL,
	"body" text NOT NULL,
	"is_internal" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tickets" (
	"id" text PRIMARY KEY NOT NULL,
	"ticket_number" text NOT NULL,
	"user_id" text NOT NULL,
	"subject" text NOT NULL,
	"category" text NOT NULL,
	"priority" text NOT NULL,
	"status" text NOT NULL,
	"assigned_admin_id" text,
	"related_trace_id" text,
	"related_provider_id" text,
	"sla_due_at" timestamp with time zone NOT NULL,
	"first_response_at" timestamp with time zone,
	"resolved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "api_keys" ADD COLUMN "user_id" text;--> statement-breakpoint
ALTER TABLE "combos" ADD COLUMN "user_id" text;--> statement-breakpoint
ALTER TABLE "combos" ADD COLUMN "is_system" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "console_users" ADD COLUMN "role" text DEFAULT 'user' NOT NULL;--> statement-breakpoint
ALTER TABLE "console_users" ADD COLUMN "name" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "console_users" ADD COLUMN "status" text DEFAULT 'active' NOT NULL;--> statement-breakpoint
ALTER TABLE "gateway_provider_accounts" ADD COLUMN "egress_ip_id" text;--> statement-breakpoint
ALTER TABLE "gateway_provider_accounts" ADD COLUMN "requests_served" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "gateway_provider_accounts" ADD COLUMN "rate_limit_hits" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "gateway_providers" ADD COLUMN "max_accounts_per_ip" integer DEFAULT 2 NOT NULL;--> statement-breakpoint
ALTER TABLE "gateway_providers" ADD COLUMN "require_static_ip" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "gateway_providers" ADD COLUMN "ip_strategy" text DEFAULT 'strict_sticky' NOT NULL;--> statement-breakpoint
ALTER TABLE "ledger_entries" ADD COLUMN "user_id" text;--> statement-breakpoint
ALTER TABLE "traces" ADD COLUMN "user_id" text;--> statement-breakpoint
ALTER TABLE "traces" ADD COLUMN "egress_ip_id" text;--> statement-breakpoint
ALTER TABLE "traces" ADD COLUMN "egress_ip_label" text;--> statement-breakpoint
ALTER TABLE "traces" ADD COLUMN "account_label" text;--> statement-breakpoint
ALTER TABLE "ticket_messages" ADD CONSTRAINT "ticket_messages_ticket_id_tickets_id_fk" FOREIGN KEY ("ticket_id") REFERENCES "public"."tickets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_user_id_console_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."console_users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "audit_logs_created_at_idx" ON "audit_logs" USING btree ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "egress_ips_ip_address_idx" ON "egress_ips" USING btree ("ip_address");--> statement-breakpoint
CREATE INDEX "ticket_messages_ticket_created_idx" ON "ticket_messages" USING btree ("ticket_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "tickets_ticket_number_idx" ON "tickets" USING btree ("ticket_number");--> statement-breakpoint
CREATE INDEX "tickets_user_updated_idx" ON "tickets" USING btree ("user_id","updated_at");--> statement-breakpoint
CREATE INDEX "tickets_status_priority_sla_idx" ON "tickets" USING btree ("status","priority","sla_due_at");--> statement-breakpoint
ALTER TABLE "gateway_provider_accounts" ADD CONSTRAINT "gateway_provider_accounts_egress_ip_id_egress_ips_id_fk" FOREIGN KEY ("egress_ip_id") REFERENCES "public"."egress_ips"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "api_keys_user_id_idx" ON "api_keys" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "combos_user_id_idx" ON "combos" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "gateway_accounts_provider_ip_idx" ON "gateway_provider_accounts" USING btree ("provider_id","egress_ip_id");--> statement-breakpoint
CREATE INDEX "ledger_entries_user_id_idx" ON "ledger_entries" USING btree ("user_id","recorded_at");--> statement-breakpoint
CREATE INDEX "traces_user_id_idx" ON "traces" USING btree ("user_id","recorded_at");