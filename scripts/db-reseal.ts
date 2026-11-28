import { resealCredentials } from "@/lib/db/reseal";
import { getDb } from "@/lib/db/queries";

const from = process.env.CORTEXGATE_SECRET_OLD ?? "";
const to = process.env.CORTEXGATE_SECRET ?? "";
if (!from || !to) {
  console.error(
    "Set CORTEXGATE_SECRET_OLD to the current secret and CORTEXGATE_SECRET to the new one.",
  );
  process.exit(1);
}

resealCredentials(from, to)
  .then(({ values, accounts, plaintext }) => {
    console.log(
      `resealed ${values} credentials across ${accounts} accounts (${plaintext} were plaintext)`,
    );
  })
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => getDb()?.$client.end());
