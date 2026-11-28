import test from "node:test";
import assert from "node:assert/strict";
import { readSse, type SseFrame } from "../lib/providers/sse.ts";

function stream(...chunks: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
      controller.close();
    },
  });
}

async function collect(...chunks: string[]): Promise<SseFrame[]> {
  const frames: SseFrame[] = [];
  for await (const frame of readSse(stream(...chunks))) frames.push(frame);
  return frames;
}

test("terminates frames with \\n\\n", async () => {
  assert.deepEqual(await collect("data: hello\n\n"), [{ event: undefined, data: "hello" }]);
});

test("terminates frames with \\r\\n\\r\\n", async () => {
  assert.deepEqual(await collect("data: hello\r\n\r\n"), [{ event: undefined, data: "hello" }]);
});

test("accepts the mixed \\r\\n\\n terminator", async () => {
  assert.deepEqual(await collect("data: hello\r\n\n"), [{ event: undefined, data: "hello" }]);
});

test("reassembles a frame split mid-delimiter", async () => {
  assert.deepEqual(await collect("data: hello\r\n", "\r\n"), [{ event: undefined, data: "hello" }]);
});

test("reassembles a frame split mid-JSON", async () => {
  assert.deepEqual(await collect('data: {"he', 'llo":1}\n\n'), [{ event: undefined, data: '{"hello":1}' }]);
});

test("joins multi-line data with \\n and keeps the event name", async () => {
  assert.deepEqual(await collect("event: message\ndata: a\ndata: b\n\n"), [
    { event: "message", data: "a\nb" },
  ]);
});

test("skips comment lines", async () => {
  assert.deepEqual(await collect(": ping\ndata: kept\n\n"), [{ event: undefined, data: "kept" }]);
});

test("discards a trailing frame with no blank line", async () => {
  assert.deepEqual(await collect("data: first\n\ndata: second"), [
    { event: undefined, data: "first" },
  ]);
});
