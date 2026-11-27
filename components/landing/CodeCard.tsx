"use client";

import { useState } from "react";
import Tabs from "@/components/ui/Tabs";
import CopyButton from "@/components/ui/CopyButton";

type LangId = "ts" | "python" | "go" | "curl";

const LANGS = [
  { id: "ts", label: "TypeScript" },
  { id: "python", label: "Python" },
  { id: "go", label: "Go" },
  { id: "curl", label: "cURL" },
];

const MODEL = "combo/coding-pro";
const BASE_URL = "https://api.cortexgate.ai/v1";

function snippet(lang: LangId, stream: boolean): string {
  if (lang === "ts") {
    return `const baseURL = "${BASE_URL}";

const response = await fetch(\`\${baseURL}/chat/completions\`, {
  method: "POST",
  headers: {
    Authorization: \`Bearer \${process.env.CORTEXGATE_API_KEY}\`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    model: "${MODEL}",
    stream: ${stream},
    messages: [{ role: "user", content: "Refactor the retry helper." }],
  }),
});

const streamed = response.body.pipeThrough(new TextDecoderStream());`;
  }

  if (lang === "python") {
    return `import os
import requests

base_url = "${BASE_URL}"

response = requests.post(
    f"{base_url}/chat/completions",
    headers={
        "Authorization": f"Bearer {os.environ['CORTEXGATE_API_KEY']}",
        "Content-Type": "application/json",
    },
    json={
        "model": "${MODEL}",
        "stream": ${stream ? "True" : "False"},
        "messages": [{"role": "user", "content": "Refactor the retry helper."}],
    },
    stream=${stream ? "True" : "False"},
)`;
  }

  if (lang === "go") {
    return `baseURL := "${BASE_URL}"

payload, err := json.Marshal(map[string]any{
    "model":  "${MODEL}",
    "stream": ${stream},
    "messages": []map[string]string{
        {"role": "user", "content": "Refactor the retry helper."},
    },
})

req, err := http.NewRequestWithContext(ctx, http.MethodPost,
    baseURL+"/chat/completions", bytes.NewReader(payload))
req.Header.Set("Authorization", "Bearer "+os.Getenv("CORTEXGATE_API_KEY"))
req.Header.Set("Content-Type", "application/json")`;
  }

  return `curl ${BASE_URL}/chat/completions \\
  -H "Authorization: Bearer $CORTEXGATE_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "model": "${MODEL}",
    "stream": ${stream},
    "messages": [
      { "role": "user", "content": "Refactor the retry helper." }
    ]
  }'`;
}

export default function CodeCard() {
  const [lang, setLang] = useState<LangId>("ts");
  const [stream, setStream] = useState(false);
  const code = snippet(lang, stream);

  return (
    <article className="card lp-card lp-span-5" aria-labelledby="code-card-title">
      <div className="lp-card-head">
        <div>
          <span className="lp-card-kicker">02 / Three API surfaces</span>
          <h3 className="lp-card-title" id="code-card-title">
            One endpoint, drop-in SDK compatibility
          </h3>
        </div>
      </div>

      <div className="lp-code-toolbar">
        <Tabs
          items={LANGS}
          value={lang}
          onChange={(id) => setLang(id as LangId)}
          ariaLabel="Code sample language"
          size="sm"
        />
        <div className="lp-code-actions">
          <button
            type="button"
            className="lp-mini-btn"
            aria-pressed={stream}
            onClick={() => setStream(!stream)}
          >
            Stream {stream ? "on" : "off"}
          </button>
          <CopyButton value={code} label="Copy" variant="ghost" />
        </div>
      </div>

      <div>
        {LANGS.map((item) => (
          <div
            key={item.id}
            role="tabpanel"
            id={`panel-${item.id}`}
            aria-labelledby={`tab-${item.id}`}
            hidden={lang !== item.id}
          >
            <pre className="lp-code" tabIndex={0}>
              <code>{snippet(item.id as LangId, stream)}</code>
            </pre>
          </div>
        ))}
      </div>

      <p className="lp-card-foot">
        Chat completions, Anthropic messages and Responses share one base URL and one key.
      </p>
    </article>
  );
}
