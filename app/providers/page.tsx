import { pageMetadata } from "@/lib/seo";
import ConsoleShell from "@/components/console/ConsoleShell";
import ProvidersManager from "@/components/providers/ProvidersManager";
import { getConsoleData } from "@/lib/db/queries";
import { loadProviderSettings } from "@/lib/providers/settings";

export const dynamic = "force-dynamic";

export const metadata = pageMetadata({
  title: "Upstream providers",
  description:
    "Manage gateway upstreams, account credentials and per-model serving prices from one console.",
  path: "/providers",
});

export default async function ProvidersPage() {
  const [settings, data] = await Promise.all([
    loadProviderSettings(),
    getConsoleData(),
  ]);

  return (
    <ConsoleShell
      active="/providers"
      title="Upstream providers"
      eyebrow="Console / Gateway"
      balance={data.balance}
      edgeBadge={data.edgeBadge}
    >
      <ProvidersManager settings={settings} />
    </ConsoleShell>
  );
}
