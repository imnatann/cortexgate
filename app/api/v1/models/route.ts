import { createHash } from "node:crypto";
import { getConsoleData } from "@/lib/db/queries";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const data = await getConsoleData();
  const payload = {
    object: "list",
    data: data.models.map((model) => ({
      id: model.id,
      object: "model",
      name: model.name,
      owned_by: model.provider,
      family: model.family,
      context_length: model.context,
      max_output_tokens: model.maxOutput,
      pricing: {
        pool_input_per_1m: model.poolIn,
        pool_output_per_1m: model.poolOut,
        list_input_per_1m: model.listIn,
        list_output_per_1m: model.listOut,
        discount_pct: model.discount,
      },
      nodes_online: model.nodes,
      ttft_ms: model.ttftMs,
      speed_tok_s: model.speed,
      cache_policy: model.cache,
      surfaces: model.surfaces,
      category: model.category,
    })),
  };

  const body = JSON.stringify(payload);
  const etag = `"${createHash("sha256").update(body).digest("hex").slice(0, 16)}"`;
  const headers = {
    "content-type": "application/json; charset=utf-8",
    etag,
    "cache-control": "public, max-age=30, s-maxage=300, stale-while-revalidate=600",
    vary: "Accept-Encoding",
  };

  const ifNoneMatch = request.headers.get("if-none-match");
  if (
    ifNoneMatch &&
    ifNoneMatch.split(",").some((tag) => tag.trim() === etag || tag.trim() === `W/${etag}`)
  ) {
    return new Response(null, { status: 304, headers });
  }

  return new Response(body, { status: 200, headers });
}
