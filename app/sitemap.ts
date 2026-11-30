import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/lib/seo";

const lastModified = new Date("2026-11-27");

const routes: [string, MetadataRoute.Sitemap[number]["changeFrequency"], number][] = [
  ["/", "daily", 1.0],
  ["/dashboard", "daily", 0.8],
  ["/models", "daily", 0.8],
  ["/playground", "weekly", 0.8],
  ["/combos", "weekly", 0.8],
  ["/keys", "weekly", 0.8],
  ["/logs", "weekly", 0.8],
  ["/tickets", "weekly", 0.7],
  ["/providers", "weekly", 0.8],
  ["/wallet", "weekly", 0.8],
  ["/publisher", "weekly", 0.8],
  ["/auth", "monthly", 0.5],
  ["/docs", "monthly", 0.5],
  ["/status", "hourly", 0.5],
  ["/terms", "yearly", 0.3],
  ["/privacy", "yearly", 0.3],
  ["/refund-policy", "yearly", 0.3],
  ["/about", "yearly", 0.3],
  ["/contact", "yearly", 0.3],
];

export default function sitemap(): MetadataRoute.Sitemap {
  return routes.map(([path, changeFrequency, priority]) => ({
    url: absoluteUrl(path),
    lastModified,
    changeFrequency,
    priority,
  }));
}
