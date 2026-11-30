import * as seo from "@/lib/seo";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import StatusDashboard from "@/components/status/StatusDashboard";
import { statusHeadline } from "@/lib/data";
import { getConsoleData } from "@/lib/db/queries";
import { loadProviderSettings } from "@/lib/providers/settings";

export const dynamic = "force-dynamic";

export const metadata = seo.pageMetadata({
  title: "Edge status and zero-retention attestation",
  description:
    "Live anycast PoP status, 90-day uptime per region, upstream fleet health, and the volatile-memory retention model behind the gateway.",
  path: "/status",
});

export default async function StatusPage() {
  const [data, settings] = await Promise.all([getConsoleData(), loadProviderSettings()]);
  const totalPoolNodes = data.providers.reduce((sum, provider) => sum + provider.poolNodes, 0);

  return (
    <>
      <SiteHeader active="/status" />

      <main id="main">
        <div className="container">
          <StatusDashboard
            operationalPops={statusHeadline.operationalPops}
            uptime90dPct={statusHeadline.uptime90dPct}
            globalP99Ms={statusHeadline.globalP99Ms}
            totalPoolNodes={totalPoolNodes}
            attestationHash={statusHeadline.attestationHash}
            pops={data.pops}
            statusRegions={data.statusRegions}
            providers={data.providers}
            settings={settings}
          />
        </div>
      </main>

      <SiteFooter />
    </>
  );
}
