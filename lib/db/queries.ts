import { neon } from "@neondatabase/serverless";
import { asc } from "drizzle-orm";
import { drizzle, type NeonHttpDatabase } from "drizzle-orm/neon-http";
import { MODELS, PROVIDERS, type Model, type Provider } from "@/lib/data";
import { toModel, toProvider } from "./map";
import * as schema from "./schema";

export interface Orderbook {
  models: Model[];
  providers: Provider[];
  source: "database" | "fixtures";
}

type Db = NeonHttpDatabase<typeof schema>;

// undefined = not yet resolved, null = no DATABASE_URL. Nothing connects until a query runs.
let client: Db | null | undefined;

export function getDb(): Db | null {
  if (client !== undefined) return client;
  const url = process.env.DATABASE_URL;
  client = url ? drizzle({ client: neon(url), schema }) : null;
  return client;
}

export async function getOrderbook(): Promise<Orderbook> {
  const db = getDb();
  if (!db) return { models: MODELS, providers: PROVIDERS, source: "fixtures" };

  const [modelRows, providerRows] = await Promise.all([
    db.select().from(schema.models).orderBy(asc(schema.models.poolInMicros)),
    db.select().from(schema.providers).orderBy(asc(schema.providers.id)),
  ]);

  return {
    models: modelRows.map(toModel),
    providers: providerRows.map(toProvider),
    source: "database",
  };
}
