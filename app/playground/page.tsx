import * as seo from "@/lib/seo";
import ConsoleShell from "@/components/console/ConsoleShell";
import PlaygroundWorkspace from "@/components/playground/PlaygroundWorkspace";

export const metadata = seo.pageMetadata({
  title: "Playground for side-by-side model routes",
  description:
    "Send one prompt to two routes, stream both replies, and read the pool, cache, and savings headers behind each answer in the browser.",
  path: "/playground",
});

export default function PlaygroundPage() {
  return (
    <ConsoleShell active="/playground" title="Playground" eyebrow="Arena" variant="workspace">
      <PlaygroundWorkspace />
    </ConsoleShell>
  );
}
