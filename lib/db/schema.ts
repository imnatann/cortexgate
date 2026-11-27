import { doublePrecision, integer, jsonb, pgTable, text } from "drizzle-orm/pg-core";
import type { ApiSurface, CachePolicy, ModelCategory, Provider } from "@/lib/data";

export const providers = pgTable("providers", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  poolNodes: integer("pool_nodes").notNull(),
  medianTtftMs: integer("median_ttft_ms").notNull(),
  failoverRatePct: doublePrecision("failover_rate_pct").notNull(),
  healthPct: doublePrecision("health_pct").notNull(),
  status: text("status").$type<Provider["status"]>().notNull(),
  spark: jsonb("spark").$type<number[]>().notNull(),
});

export const models = pgTable("models", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  // No FK: the fixture catalog lists upstreams (qwen) that have no row in the nine-pool provider table.
  provider: text("provider").notNull(),
  family: text("family").notNull(),
  contextWindow: integer("context_window").notNull(),
  maxOutput: integer("max_output").notNull(),
  ttftMs: integer("ttft_ms").notNull(),
  speed: integer("speed").notNull(),
  poolInMicros: integer("pool_in_micros").notNull(),
  poolOutMicros: integer("pool_out_micros").notNull(),
  listInMicros: integer("list_in_micros").notNull(),
  listOutMicros: integer("list_out_micros").notNull(),
  discountPct: doublePrecision("discount_pct").notNull(),
  nodes: integer("nodes").notNull(),
  tags: jsonb("tags").$type<string[]>().notNull(),
  cache: text("cache").$type<CachePolicy>().notNull(),
  surfaces: jsonb("surfaces").$type<ApiSurface[]>().notNull(),
  category: text("category").$type<ModelCategory>().notNull(),
});
