import * as seo from "@/lib/seo";
import Link from "next/link";
import ConsoleShell from "@/components/console/ConsoleShell";
import KeysManager from "@/components/keys/KeysManager";
import { keyRows, policyRows } from "@/lib/data";

export const metadata = seo.pageMetadata({
  title: "API keys and spend caps",
  description:
    "Issue gateway keys, set hard spend caps, rotate credentials and revoke access. Zero retention is enforced at the edge proxy.",
  path: "/keys",
});

export default function KeysPage() {
  return (
    <ConsoleShell
      active="/keys"
      eyebrow="Console / Developer"
      title="API keys"
      breadcrumb="Console / API keys"
      actions={
        <Link className="btn btn-outline" href="/status">
          Retention attestation
        </Link>
      }
    >
      <div className="stack">
        <KeysManager initialKeys={keyRows} policies={policyRows} />
      </div>
    </ConsoleShell>
  );
}
