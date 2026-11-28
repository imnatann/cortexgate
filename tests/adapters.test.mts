import test from "node:test";
import assert from "node:assert/strict";
import { createOpenAiAdapter } from "../lib/providers/openai.ts";
import { createAnthropicAdapter } from "../lib/providers/anthropic.ts";
import { createResponsesAdapter } from "../lib/providers/responses.ts";

const stub = { id: "test", label: "Test", envPrefix: "TEST" };

test("[OI] chunk carries content and reasoning_content", () => {
  const adapter = createOpenAiAdapter(stub);
  const frame = {
    id: "chatcmpl-1",
    object: "chat.completion.chunk",
    choices: [
      {
        index: 0,
        delta: { content: "Hi", reasoning_content: "because" },
        finish_reason: null,
      },
    ],
  };
  assert.deepEqual(adapter.parseEvent(JSON.stringify(frame)), {
    events: [
      { type: "text", text: "Hi" },
      { type: "reasoning", text: "because" },
    ],
    done: false,
  });
});

test("[OI] usage-only chunk with empty choices reports usage", () => {
  const adapter = createOpenAiAdapter(stub);
  const frame = {
    id: "chatcmpl-1",
    choices: [],
    usage: {
      prompt_tokens: 10,
      completion_tokens: 5,
      prompt_tokens_details: { cached_tokens: 2 },
    },
  };
  assert.deepEqual(adapter.parseEvent(JSON.stringify(frame)), {
    events: [{ type: "usage", promptTokens: 10, completionTokens: 5, cachedPromptTokens: 2 }],
    done: false,
  });
});

test("[OI] [DONE] marks the stream done", () => {
  const adapter = createOpenAiAdapter(stub);
  assert.deepEqual(adapter.parseEvent("[DONE]"), { events: [], done: true });
});

test("Anthropic message_start, deltas, message_delta and message_stop", () => {
  const adapter = createAnthropicAdapter(stub);

  assert.deepEqual(
    adapter.parseEvent(
      JSON.stringify({
        type: "message_start",
        message: { usage: { input_tokens: 12, output_tokens: 1, cache_read_input_tokens: 3 } },
      }),
    ),
    {
      events: [{ type: "usage", promptTokens: 12, completionTokens: 1, cachedPromptTokens: 3 }],
      done: false,
    },
  );

  assert.deepEqual(
    adapter.parseEvent(
      JSON.stringify({
        type: "content_block_delta",
        index: 0,
        delta: { type: "text_delta", text: "Hello" },
      }),
    ),
    { events: [{ type: "text", text: "Hello" }], done: false },
  );

  assert.deepEqual(
    adapter.parseEvent(
      JSON.stringify({
        type: "content_block_delta",
        index: 1,
        delta: { type: "input_json_delta", partial_json: '{"a":1}' },
      }),
    ),
    {
      events: [{ type: "tool_call", id: "", name: "", arguments: '{"a":1}', index: 1 }],
      done: false,
    },
  );

  assert.deepEqual(
    adapter.parseEvent(
      JSON.stringify({
        type: "message_delta",
        delta: { stop_reason: "end_turn" },
        usage: { output_tokens: 20 },
      }),
    ),
    {
      events: [
        { type: "usage", promptTokens: 0, completionTokens: 20, cachedPromptTokens: 0 },
        { type: "finish", reason: "stop" },
      ],
      done: false,
    },
  );

  assert.deepEqual(adapter.parseEvent(JSON.stringify({ type: "message_stop" })), {
    events: [],
    done: true,
  });
});

test("Responses output_text delta then incomplete finishes with length", () => {
  const adapter = createResponsesAdapter(stub);

  assert.deepEqual(
    adapter.parseEvent(
      JSON.stringify({ type: "response.output_text.delta", delta: "partial" }),
    ),
    { events: [{ type: "text", text: "partial" }], done: false },
  );

  assert.deepEqual(
    adapter.parseEvent(
      JSON.stringify({
        type: "response.incomplete",
        response: {
          usage: {
            input_tokens: 7,
            output_tokens: 3,
            input_tokens_details: { cached_tokens: 1 },
          },
          incomplete_details: { reason: "max_output_tokens" },
        },
      }),
    ),
    {
      events: [
        { type: "usage", promptTokens: 7, completionTokens: 3, cachedPromptTokens: 1 },
        { type: "finish", reason: "length" },
      ],
      done: true,
    },
  );
});
