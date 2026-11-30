import { createHash } from "node:crypto";
import { announcementToWire } from "@/lib/announcements";
import { listLiveAnnouncements } from "@/lib/db/queries";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Public announcement feed for the site banner. Only announcements that are active and inside their
 * window are returned; drafts and expired rows never leave the server.
 */
export async function GET(request: Request) {
  const announcements = await listLiveAnnouncements();
  const payload = {
    object: "list",
    data: announcements.map((announcement) => ({
      object: "announcement",
      ...announcementToWire(announcement),
    })),
  };

  const body = JSON.stringify(payload);
  const etag = `"${createHash("sha256").update(body).digest("hex").slice(0, 16)}"`;
  const headers = {
    "content-type": "application/json; charset=utf-8",
    etag,
    // Publishing must be visible at once, so nothing may serve a stale copy; the ETag keeps a
    // revalidation down to a 304.
    "cache-control": "public, max-age=0, s-maxage=0, must-revalidate",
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
