import * as seo from "@/lib/seo";
import Link from "next/link";
import ConsoleShell from "@/components/console/ConsoleShell";
import TraceInspector from "@/components/logs/TraceInspector";
import { getConsoleData } from "@/lib/db/queries";

export const dynamic = "force-dynamic";

export const metadata = seo.pageMetadata({
  title: "Request logs and stage timing",
  description:
    "Filter retained request traces by status, model and edge PoP, read stage timing in the waterfall, and export the filtered rows as CSV.",
  path: "/logs",
});

export default async function LogsPage() {
  const data = await getConsoleData();
  return (
    <ConsoleShell
      active="/logs"
      balance={data.balance}
      edgeBadge={data.edgeBadge}
      eyebrow="Console / Developer"
      title="Request logs"
      breadcrumb="Console / Request logs"
      actions={
        <Link className="btn btn-outline" href="/keys">
          Manage API keys
        </Link>
      }
    >
      <div className="stack">
        <TraceInspector traces={data.traces} models={data.models} pops={data.pops} />
      </div>
    </ConsoleShell>
  );
}
