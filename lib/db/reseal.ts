import { eq } from "drizzle-orm";
import { open, seal } from "@/lib/crypto";
import { getDb } from "@/lib/db/queries";
import { gatewayAccounts } from "@/lib/db/schema";

const PREFIX = "enc:v1:";

/**
 * Re-encrypt every stored credential from one passphrase to another, in one transaction.
 * A row whose `open` throws (wrong `from`) aborts the whole run, so a partial re-seal is impossible.
 */
export async function resealCredentials(
  from: string,
  to: string,
): Promise<{ accounts: number; values: number; plaintext: number }> {
  if (from === to) throw new Error("Refusing to reseal: the old and new secrets are identical.");
  const db = getDb();
  if (!db) throw new Error("DATABASE_URL is not set");

  const rows = await db
    .select({
      id: gatewayAccounts.id,
      credential: gatewayAccounts.credential,
      refreshToken: gatewayAccounts.refreshToken,
    })
    .from(gatewayAccounts);

  let accounts = 0;
  let values = 0;
  let plaintext = 0;

  await db.transaction(async (tx) => {
    for (const row of rows) {
      if (!row.credential.startsWith(PREFIX)) plaintext += 1;
      if (row.refreshToken !== null && !row.refreshToken.startsWith(PREFIX)) plaintext += 1;
      await tx
        .update(gatewayAccounts)
        .set({
          credential: seal(open(row.credential, from), to),
          refreshToken:
            row.refreshToken === null ? null : seal(open(row.refreshToken, from), to),
        })
        .where(eq(gatewayAccounts.id, row.id));
      accounts += 1;
      values += row.refreshToken === null ? 1 : 2;
    }
  });

  return { accounts, values, plaintext };
}
