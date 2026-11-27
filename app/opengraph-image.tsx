import { ImageResponse } from "next/og";

export const alt = "CortexGate: pay-as-you-go multi-LLM gateway";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function opengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "#0D0F12",
          color: "#F4F4F2",
          padding: "72px 80px",
          fontFamily:
            "ui-sans-serif, system-ui, -apple-system, Segoe UI, Helvetica, Arial, sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <div
            style={{
              width: 56,
              height: 56,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              border: "2px solid #F4F4F2",
            }}
          >
            <div style={{ width: 24, height: 24, border: "2px solid #F4F4F2" }} />
          </div>
          <div style={{ fontSize: 34, letterSpacing: -0.5 }}>CortexGate</div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 28 }}>
          <div
            style={{
              fontSize: 76,
              lineHeight: 1.05,
              letterSpacing: -2,
              maxWidth: 900,
            }}
          >
            Pooled inference capacity behind one endpoint.
          </div>
          <div
            style={{
              fontSize: 28,
              color: "#A7ADB8",
              fontFamily:
                "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
            }}
          >
            SGP-01 | 3.6ms | 99.999% SLA
          </div>
        </div>

        <div
          style={{
            fontSize: 22,
            color: "#8A909B",
            fontFamily:
              "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
          }}
        >
          Per-token billing. No subscription.
        </div>
      </div>
    ),
    size,
  );
}
