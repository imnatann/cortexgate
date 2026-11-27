import type { Model, Provider } from "@/lib/data";
import { models, providers } from "./schema";

const MICROS = 1_000_000;
const toMicros = (rate: number) => Math.round(rate * MICROS);
const fromMicros = (micros: number) => micros / MICROS;

export function toModelRow(model: Model): typeof models.$inferInsert {
  return {
    id: model.id,
    name: model.name,
    provider: model.provider,
    family: model.family,
    contextWindow: model.context,
    maxOutput: model.maxOutput,
    ttftMs: model.ttftMs,
    speed: model.speed,
    poolInMicros: toMicros(model.poolIn),
    poolOutMicros: toMicros(model.poolOut),
    listInMicros: toMicros(model.listIn),
    listOutMicros: toMicros(model.listOut),
    discountPct: model.discount,
    nodes: model.nodes,
    tags: model.tags,
    cache: model.cache,
    surfaces: model.surfaces,
    category: model.category,
  };
}

export function toModel(row: typeof models.$inferSelect): Model {
  return {
    id: row.id,
    name: row.name,
    provider: row.provider,
    family: row.family,
    context: row.contextWindow,
    maxOutput: row.maxOutput,
    ttftMs: row.ttftMs,
    speed: row.speed,
    poolIn: fromMicros(row.poolInMicros),
    poolOut: fromMicros(row.poolOutMicros),
    listIn: fromMicros(row.listInMicros),
    listOut: fromMicros(row.listOutMicros),
    discount: row.discountPct,
    nodes: row.nodes,
    tags: row.tags,
    cache: row.cache,
    surfaces: row.surfaces,
    category: row.category,
  };
}

export function toProviderRow(provider: Provider): typeof providers.$inferInsert {
  return {
    id: provider.id,
    name: provider.name,
    poolNodes: provider.poolNodes,
    medianTtftMs: provider.medianTtftMs,
    failoverRatePct: provider.failoverRatePct,
    healthPct: provider.healthPct,
    status: provider.status,
    spark: provider.spark,
  };
}

export function toProvider(row: typeof providers.$inferSelect): Provider {
  return {
    id: row.id,
    name: row.name,
    poolNodes: row.poolNodes,
    medianTtftMs: row.medianTtftMs,
    failoverRatePct: row.failoverRatePct,
    healthPct: row.healthPct,
    status: row.status,
    spark: row.spark,
  };
}
