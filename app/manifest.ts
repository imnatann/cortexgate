import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "CortexGate",
    short_name: "CortexGate",
    description:
      "Pay-as-you-go multi-LLM gateway and pooled inference marketplace with deterministic server-side failover.",
    start_url: "/",
    display: "standalone",
    background_color: "#f6f5f1",
    theme_color: "#2255dd",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
  };
}
