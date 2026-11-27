import * as seo from "@/lib/seo";
import CombosStudio from "@/components/combos/CombosStudio";
import { getConsoleData } from "@/lib/db/queries";

export const dynamic = "force-dynamic";

export const metadata = seo.pageMetadata({
  title: "Combos Studio for pooled model aliases",
  description:
    "Bundle pooled models behind one alias with ordered failover, sticky prompt caching, a reasoning clamp, and per-route budget caps.",
  path: "/combos",
});

export default async function CombosPage() {
  const data = await getConsoleData();
  return <CombosStudio
        combos={data.combos}
        models={data.models}
        balance={data.balance}
        edgeBadge={data.edgeBadge}
      />;
}
