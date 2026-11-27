import * as seo from "@/lib/seo";
import ConsoleShell from "@/components/console/ConsoleShell";
import PlaygroundWorkspace from "@/components/playground/PlaygroundWorkspace";
import { getConsoleData } from "@/lib/db/queries";

export const dynamic = "force-dynamic";

export const metadata = seo.pageMetadata({
  title: "Playground for side-by-side model routes",
  description:
    "Send one prompt to two routes, stream both replies, and read the pool, cache, and savings headers behind each answer in the browser.",
  path: "/playground",
});

export default async function PlaygroundPage() {
  const data = await getConsoleData();
  return (
    <ConsoleShell active="/playground"
      balance={data.balance}
      edgeBadge={data.edgeBadge} title="Playground" eyebrow="Arena" variant="workspace">
      <PlaygroundWorkspace combos={data.combos} models={data.models} />
    </ConsoleShell>
  );
}
