import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { MODELS, PROVIDERS } from "../data";
import { toModelRow, toProviderRow } from "./map";
import { models, providers } from "./schema";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set");
  process.exit(1);
}

const db = drizzle({ client: neon(url) });

// package.json is CJS, so no top-level await. One batch = one neon-http transaction, so a failure
// never leaves the orderbook half-wiped; neon-http has no interactive transaction.
async function main() {
  await db.batch([
    db.delete(models),
    db.delete(providers),
    db.insert(providers).values(PROVIDERS.map(toProviderRow)),
    db.insert(models).values(MODELS.map(toModelRow)),
  ]);

  console.log(`seeded ${PROVIDERS.length} providers, ${MODELS.length} models`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
