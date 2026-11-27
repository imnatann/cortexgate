import * as seo from "@/lib/seo";
import CombosStudio from "@/components/combos/CombosStudio";

export const metadata = seo.pageMetadata({
  title: "Combos Studio for pooled model aliases",
  description:
    "Bundle pooled models behind one alias with ordered failover, sticky prompt caching, a reasoning clamp, and per-route budget caps.",
  path: "/combos",
});

export default function CombosPage() {
  return <CombosStudio />;
}
