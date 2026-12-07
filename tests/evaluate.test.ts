import assert from "node:assert/strict";
import { test } from "node:test";
import { createClient as createServer, SNAPSHOT_SCHEMA_VERSION } from "shipdit";
import { createClient as createBrowser } from "shipdit/client";
import { createShipdReact } from "shipdit/client/react";
import type { FlagDefinitions } from "./src/generated/flags.js";

const key = "new-checkout";
const defaults = { [key]: false } as const;

test("server evaluates a snapshot locally with request context", async () => {
  const client = createServer<FlagDefinitions>({
    sdkKey: "shipd_sdk_server_smoke",
    defaults,
    events: false,
    refreshIntervalMs: 0,
    fetch: async (url, init) => {
      assert.match(String(url), /\/sdk\/v1\/snapshot$/);
      assert.equal(init?.method ?? "GET", "GET");
      return Response.json({
        schemaVersion: SNAPSHOT_SCHEMA_VERSION,
        projectId: "project",
        environmentId: "env",
        environmentKey: "production",
        version: 1,
        generatedAt: "2026-01-01T00:00:00Z",
        flags: {
          [key]: {
            key,
            type: "boolean",
            default: false,
            enabled: true,
            version: 1,
            rules: [
              {
                id: "pro",
                conditions: [
                  { kind: "attribute", attribute: "plan", operator: "eq", value: "pro" },
                ],
                serve: { kind: "boolean", value: true },
              },
            ],
            fallthrough: { kind: "boolean", value: false },
          },
        },
      });
    },
  });
  try {
    assert.equal(client.isEnabled(key), false);
    await client.ready();
    assert.equal(client.isEnabled(key, { userId: "a", attributes: { plan: "pro" } }), true);
    assert.equal(client.isEnabled(key, { userId: "b" }), false);
  } finally {
    await client.close();
  }
});

test(
  "browser requests evaluated values and scopes fallback by identity",
  { timeout: 5_000 },
  async () => {
    assert.equal(typeof createShipdReact<FlagDefinitions>().useFlag, "function");
    const { promise: failedRefresh, resolve: onError } = Promise.withResolvers<void>();
    let offline = false;
    const browser = createBrowser<FlagDefinitions>({
      sdkKey: "shipd_sdk_client_smoke",
      defaults,
      events: false,
      automaticTraits: false,
      refreshIntervalMs: 25,
      onError: () => onError(),
      fetch: async (url, init) => {
        assert.match(String(url), /\/sdk\/v1\/evaluate$/);
        assert.equal(init?.method, "POST");
        assert.deepEqual(JSON.parse(String(init?.body)).keys, [key]);
        if (offline) return new Response(null, { status: 503 });
        return Response.json({
          version: 1,
          environmentId: "env",
          values: { [key]: { value: true, reason: "fallthrough" } },
        });
      },
    });
    try {
      assert.equal(browser.isEnabled(key), false);
      await browser.ready();
      assert.equal(browser.isEnabled(key), true);
      offline = true;
      await failedRefresh;
      assert.equal(browser.isEnabled(key), true);
      browser.identify({ userId: "new-user" });
      assert.equal(browser.isEnabled(key), false);
    } finally {
      await browser.close();
    }
  },
);
