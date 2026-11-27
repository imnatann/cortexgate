import * as seo from "@/lib/seo";
import Link from "next/link";
import ConsoleShell from "@/components/console/ConsoleShell";
import TraceInspector from "@/components/logs/TraceInspector";

export const metadata = seo.pageMetadata({
  title: "Request logs and stage timing",
  description:
    "Filter retained request traces by status, model and edge PoP, read stage timing in the waterfall, and export the filtered rows as CSV.",
  path: "/logs",
});

export default function LogsPage() {
  return (
    <ConsoleShell
      active="/logs"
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
        <TraceInspector />
      </div>
    </ConsoleShell>
  );
}
