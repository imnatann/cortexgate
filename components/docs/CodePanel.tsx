"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import Tabs from "@/components/ui/Tabs";
import CopyButton from "@/components/ui/CopyButton";
import styles from "@/app/docs/docs.module.css";

type LangId = "ts" | "py" | "go" | "curl" | "anthropic";
type TokenKind = "plain" | "kw" | "str" | "com" | "num" | "key" | "field";

interface Token {
  text: string;
  kind: TokenKind;
}

const LANG_ITEMS: { id: LangId; label: string }[] = [
  { id: "ts", label: "TypeScript" },
  { id: "py", label: "Python" },
  { id: "go", label: "Go" },
  { id: "curl", label: "cURL" },
  { id: "anthropic", label: "Anthropic SDK" },
];

const SNIPPETS: Record<LangId, string> = {
  ts: `const res = await fetch("https://api.cortexgate.ai/v1/chat/completions", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    Authorization: \`Bearer \${process.env.CORTEXGATE_API_KEY}\`,
  },
  body: JSON.stringify({
    model: "openai/gpt-5",
    messages: [{ role: "user", content: "Summarize this diff." }],
  }),
});

const data = await res.json();
console.log(data.choices[0].message.content);
console.log(res.headers.get("x-cortexgate-cost-usd"));`,
  py: `import os
import requests

res = requests.post(
    "https://api.cortexgate.ai/v1/chat/completions",
    headers={
        "Content-Type": "application/json",
        "Authorization": f"Bearer {os.environ['CORTEXGATE_API_KEY']}",
    },
    json={
        "model": "openai/gpt-5",
        "messages": [{"role": "user", "content": "Summarize this diff."}],
    },
    timeout=30,
)

data = res.json()
print(data["choices"][0]["message"]["content"])
print(res.headers["x-cortexgate-cost-usd"])`,
  go: `package main

import (
    "bytes"
    "fmt"
    "io"
    "net/http"
    "os"
)

func main() {
    body := []byte(\`{"model":"openai/gpt-5","messages":[{"role":"user","content":"Summarize this diff."}]}\`)
    req, _ := http.NewRequest("POST", "https://api.cortexgate.ai/v1/chat/completions", bytes.NewReader(body))
    req.Header.Set("Authorization", "Bearer "+os.Getenv("CORTEXGATE_API_KEY"))
    req.Header.Set("Content-Type", "application/json")

    res, err := http.DefaultClient.Do(req)
    if err != nil {
        panic(err)
    }
    defer res.Body.Close()

    out, _ := io.ReadAll(res.Body)
    fmt.Println(string(out))
}`,
  curl: `# request.json holds model, messages and stream
curl https://api.cortexgate.ai/v1/chat/completions \\
  -H "Authorization: Bearer $CORTEXGATE_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d @request.json`,
  anthropic: `import Anthropic from "@anthropic-ai/sdk";

const client = new Anthropic({
  baseURL: "https://api.cortexgate.ai",
  apiKey: process.env.CORTEXGATE_API_KEY,
});

const message = await client.messages.create({
  model: "anthropic/claude-3.7-sonnet",
  max_tokens: 1024,
  messages: [{ role: "user", content: "Explain this stack trace." }],
});

console.log(message.content);`,
};

const KEYWORDS: Record<LangId, Record<string, true>> = {
  ts: {
    import: true,
    from: true,
    const: true,
    let: true,
    new: true,
    await: true,
    for: true,
    of: true,
    async: true,
    function: true,
    return: true,
    export: true,
  },
  anthropic: {
    import: true,
    from: true,
    const: true,
    let: true,
    new: true,
    await: true,
    for: true,
    of: true,
    async: true,
    function: true,
    return: true,
    export: true,
  },
  py: {
    import: true,
    from: true,
    for: true,
    in: true,
    with: true,
    as: true,
    def: true,
    return: true,
    print: true,
    True: true,
    False: true,
    None: true,
  },
  go: {
    package: true,
    import: true,
    func: true,
    return: true,
    if: true,
    err: true,
    nil: true,
    defer: true,
    var: true,
    const: true,
    type: true,
    struct: true,
  },
  curl: { curl: true },
};

const COMMENT_PREFIX: Record<LangId, string> = {
  ts: "//",
  anthropic: "//",
  py: "#",
  go: "//",
  curl: "#",
};

const HIGHLIGHTED: Record<string, true> = {
  baseURL: true,
  base_url: true,
  BaseURL: true,
  ANTHROPIC_BASE_URL: true,
  ANTHROPIC_AUTH_TOKEN: true,
  OPENAI_API_BASE: true,
  OPENAI_API_KEY: true,
};

const STRING_PATTERN = /^(?:`(?:[^`\\]|\\.)*`|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')/;
const NUMBER_PATTERN = /^\d[\w.]*/;
const WORD_PATTERN = /^[A-Za-z_$][\w$]*/;

function tokenizeLine(
  line: string,
  lang: LangId,
  keywords: Record<string, true>,
): Token[] {
  const tokens: Token[] = [];
  const comment = COMMENT_PREFIX[lang];
  let index = 0;
  let plain = "";

  function flush() {
    if (plain) {
      tokens.push({ text: plain, kind: "plain" });
      plain = "";
    }
  }

  while (index < line.length) {
    if (line.startsWith(comment, index)) {
      flush();
      tokens.push({ text: line.slice(index), kind: "com" });
      break;
    }

    const rest = line.slice(index);
    const stringMatch = STRING_PATTERN.exec(rest);
    if (stringMatch) {
      flush();
      tokens.push({ text: stringMatch[0], kind: "str" });
      index += stringMatch[0].length;
      continue;
    }

    const numberMatch = NUMBER_PATTERN.exec(rest);
    if (numberMatch) {
      flush();
      tokens.push({ text: numberMatch[0], kind: "num" });
      index += numberMatch[0].length;
      continue;
    }

    const wordMatch = WORD_PATTERN.exec(rest);
    if (wordMatch) {
      flush();
      const word = wordMatch[0];
      const kind: TokenKind = HIGHLIGHTED[word]
        ? "key"
        : keywords[word]
          ? "kw"
          : "plain";
      tokens.push({ text: word, kind });
      index += word.length;
      continue;
    }

    plain += line[index];
    index += 1;
  }

  flush();
  return tokens;
}

function highlight(code: string, lang: LangId): Token[][] {
  return code.split("\n").map((line) => tokenizeLine(line, lang, KEYWORDS[lang]));
}

function tokenizeJsonLine(line: string): Token[] {
  const tokens: Token[] = [];
  let index = 0;
  let plain = "";

  function flush() {
    if (plain) {
      tokens.push({ text: plain, kind: "plain" });
      plain = "";
    }
  }

  while (index < line.length) {
    const rest = line.slice(index);

    const stringMatch = STRING_PATTERN.exec(rest);
    if (stringMatch) {
      flush();
      const isField = /^\s*:/.test(rest.slice(stringMatch[0].length));
      tokens.push({ text: stringMatch[0], kind: isField ? "field" : "str" });
      index += stringMatch[0].length;
      continue;
    }

    const numberMatch = NUMBER_PATTERN.exec(rest);
    if (numberMatch) {
      flush();
      tokens.push({ text: numberMatch[0], kind: "num" });
      index += numberMatch[0].length;
      continue;
    }

    plain += line[index];
    index += 1;
  }

  flush();
  return tokens;
}

const TOKEN_STYLE: Record<TokenKind, CSSProperties> = {
  plain: { color: "var(--ink-primary)" },
  kw: { color: "var(--syntax-keyword)", fontWeight: 500 },
  str: { color: "var(--syntax-string)" },
  com: { color: "var(--syntax-comment)", fontStyle: "italic" },
  num: { color: "var(--syntax-number)", fontVariantNumeric: "tabular-nums" },
  key: { color: "var(--syntax-func)", fontWeight: 500 },
  field: { color: "var(--ink-primary)" },
};

const HIGHLIGHTED_LINE: CSSProperties = {
  background: "var(--accent-tint)",
};

const RESPONSE_JSON = `{
  "id": "chatcmpl_cg_8f21",
  "object": "chat.completion",
  "model": "openai/gpt-5",
  "choices": [
    {
      "index": 0,
      "message": { "role": "assistant", "content": "The diff widens the retry cap to 8s." },
      "finish_reason": "stop"
    }
  ],
  "usage": {
    "prompt_tokens": 1248,
    "completion_tokens": 512,
    "total_tokens": 1760,
    "prompt_tokens_details": { "cached_tokens": 896 }
  },
  "cortexgate_settlement": {
    "route": "openai/gpt-5",
    "pop": "SGP-01",
    "buyer_charge_usd": 0.00144,
    "publisher_credit_usd": 0.00101,
    "platform_fee_usd": 0.00043,
    "rail": "prepaid_credit"
  }
}`;

type RequestState = "idle" | "sending" | "done";

const RESPONSE_LINES = RESPONSE_JSON.split("\n").map(tokenizeJsonLine);

export default function CodePanel() {
  const [lang, setLang] = useState<LangId>("ts");
  const [request, setRequest] = useState<RequestState>("idle");
  const timer = useRef<number | undefined>(undefined);

  useEffect(
    () => () => {
      window.clearTimeout(timer.current);
    },
    [],
  );

  const code = SNIPPETS[lang];

  function sendRequest() {
    window.clearTimeout(timer.current);
    setRequest("sending");
    timer.current = window.setTimeout(() => setRequest("done"), 520);
  }

  return (
    <div className={styles.codePanel}>
      <div className={styles.codePanelHead}>
        <span className="eyebrow">Live example</span>
        <span className={styles.codePanelPop}>
          <span className="dot" aria-hidden="true" />
          <span className="mono">SGP-01</span>
        </span>
      </div>

      <Tabs
        items={LANG_ITEMS}
        value={lang}
        onChange={(id) => setLang(id as LangId)}
        ariaLabel="Code language"
        size="sm"
      />

      <div className={styles.codeFrame}>
        <div className={styles.codeFrameHead}>
          <span className={styles.codeFileName}>
            {lang === "curl" ? "request.sh" : lang === "py" ? "request.py" : lang === "go" ? "main.go" : "request.ts"}
          </span>
          <CopyButton value={code} label="Copy code" variant="ghost" />
        </div>

        {LANG_ITEMS.map((item) => {
          const itemLines = highlight(SNIPPETS[item.id], item.id);
          const itemHighlight = itemLines.findIndex((tokens) =>
            tokens.some((token) => token.kind === "key"),
          );
          return (
            <div
              key={item.id}
              role="tabpanel"
              id={`panel-${item.id}`}
              aria-labelledby={`tab-${item.id}`}
              hidden={lang !== item.id}
              className={styles.codeScroll}
            >
              <pre className={styles.codeBlock}>
                <code>
                  {itemLines.map((tokens, lineIndex) => (
                    <span
                      key={`${item.id}-${lineIndex}`}
                      className={styles.codeLine}
                      data-highlighted={itemHighlight === lineIndex ? "true" : undefined}
                      style={itemHighlight === lineIndex ? HIGHLIGHTED_LINE : undefined}
                    >
                      {tokens.length === 0 ? "\u00a0" : null}
                      {tokens.map((token, tokenIndex) => (
                        <span
                          key={`${item.id}-${lineIndex}-${tokenIndex}`}
                          style={TOKEN_STYLE[token.kind]}
                        >
                          {token.text}
                        </span>
                      ))}
                    </span>
                  ))}
                </code>
              </pre>
            </div>
          );
        })}
      </div>

      <div className={styles.runArea}>
        <button
          type="button"
          className="btn btn-solid"
          onClick={sendRequest}
          disabled={request === "sending"}
          aria-describedby="run-note"
        >
          {request === "sending" ? "Sending" : "Try request"}
        </button>
        {request === "done" ? (
          <button type="button" className="btn btn-ghost" onClick={() => setRequest("idle")}>
            Clear
          </button>
        ) : null}
        <p id="run-note" className={styles.runNote}>
          Response preview.
        </p>
      </div>

      <div className={styles.responseCard}>
        <div className={styles.responseHead}>
          <span className={styles.responseStatus}>
            <span
              className={request === "done" ? "dot" : "status-dot"}
              aria-hidden="true"
            />
            <span className="mono">
              {request === "done" ? "200 OK" : request === "sending" ? "Sending" : "Ready"}
            </span>
          </span>
          <span className={`mono ${styles.responseLatency}`}>
            {request === "done" ? "114ms" : request === "sending" ? "..." : "idle"}
          </span>
        </div>

        {request === "done" ? (
          <pre className={styles.responseJson}>
            <code>
              {RESPONSE_LINES.map((tokens, lineIndex) => (
                <span key={`res-${lineIndex}`} className={styles.codeLine}>
                  {tokens.length === 0 ? "\u00a0" : null}
                  {tokens.map((token, tokenIndex) => (
                    <span
                      key={`res-${lineIndex}-${tokenIndex}`}
                      style={TOKEN_STYLE[token.kind]}
                    >
                      {token.text}
                    </span>
                  ))}
                </span>
              ))}
            </code>
          </pre>
        ) : (
          <div className={styles.responseEmpty}>
            <p>
              {request === "sending"
                ? "Assembling the response."
                : "Run the example to see a completion with usage and settlement fields."}
            </p>
          </div>
        )}
        <span className="cg-visually-hidden" role="status" aria-live="polite">
          {request === "done"
            ? "Response ready: 200 OK in 114 milliseconds."
            : request === "sending"
              ? "Sending request."
              : ""}
        </span>
      </div>
    </div>
  );
}
