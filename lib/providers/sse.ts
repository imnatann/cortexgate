/**
 * SSE plumbing shared by every adapter. Two directions, deliberately separate:
 * `readSse` de-frames an upstream stream into raw `data:` payloads, and `sseFrame` frames the
 * gateway's own output. No adapter parses SSE itself, so a new upstream only supplies a payload
 * translator.
 */

export interface SseFrame {
  event?: string;
  data: string;
}

/**
 * De-frames `text/event-stream`. Handles `\r\n`, multi-line `data:` fields joined with `\n`, and
 * comment lines (`: ping`) that several upstreams use as keep-alives.
 */
export async function* readSse(body: ReadableStream<Uint8Array>): AsyncGenerator<SseFrame> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      let boundary = buffer.search(/\r?\n\r?\n/);
      while (boundary !== -1) {
        const raw = buffer.slice(0, boundary);
        const match = /\r?\n\r?\n/.exec(buffer.slice(boundary));
        buffer = buffer.slice(boundary + (match ? match[0].length : 2));

        let event: string | undefined;
        const data: string[] = [];
        for (const line of raw.split(/\r?\n/)) {
          if (line === "" || line.startsWith(":")) continue;
          const colon = line.indexOf(":");
          const field = colon === -1 ? line : line.slice(0, colon);
          const value = colon === -1 ? "" : line.slice(colon + 1).replace(/^ /, "");
          if (field === "event") event = value;
          else if (field === "data") data.push(value);
        }
        if (data.length > 0) yield { event, data: data.join("\n") };

        boundary = buffer.search(/\r?\n\r?\n/);
      }
    }
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}

/** One SSE frame. `JSON.stringify` of an [OI] chunk, or a bare string for `[DONE]`. */
export function sseFrame(payload: string | object): Uint8Array {
  const body = typeof payload === "string" ? payload : JSON.stringify(payload);
  return new TextEncoder().encode(`data: ${body}\n\n`);
}

/** `data: [DONE]` — the sentinel every [OI]-compatible client waits for. */
export const SSE_DONE = sseFrame("[DONE]");

/** An [OI] `chat.completion.chunk` with one delta. */
export function chatChunk(options: {
  id: string;
  created: number;
  model: string;
  delta: Record<string, unknown>;
  finishReason?: string | null;
}) {
  return {
    id: options.id,
    object: "chat.completion.chunk",
    created: options.created,
    model: options.model,
    choices: [
      {
        index: 0,
        delta: options.delta,
        finish_reason: options.finishReason ?? null,
      },
    ],
  };
}
