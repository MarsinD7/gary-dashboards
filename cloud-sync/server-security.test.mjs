import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const SERVER_PATH = fileURLToPath(new URL("./server.mjs", import.meta.url));

async function withServer(envOverrides, fn) {
  const port = 24000 + Math.floor(Math.random() * 10000);
  const child = spawn(process.execPath, [SERVER_PATH], {
    env: {
      ...process.env,
      PORT: String(port),
      ALLOWED_EMAIL: "owner@example.test",
      BUILD_COMMIT: "test-sec-build",
      APPLE_MUSIC_CRON_TOKEN: "test-cron-secret-value",
      STUDIO_VERIFY_KEY: "MCowBQYDK2VwAyEAomf2g1-6sFz0mL_hf7-zhNxnQ9RDTYOvG2aj44firCk",
      ...envOverrides,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });

  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Server start timeout")), 10000);
    let stderr = "";
    child.stderr.on("data", (d) => { stderr += d.toString(); });
    child.stdout.on("data", (d) => {
      if (d.toString().includes("listening on")) {
        clearTimeout(timer);
        resolve();
      }
    });
    child.on("exit", (code) => {
      clearTimeout(timer);
      reject(new Error(`Server exited early (${code}): ${stderr}`));
    });
  });

  const base = `http://127.0.0.1:${port}`;
  try {
    await fn(base);
  } finally {
    child.kill("SIGTERM");
    await new Promise((r) => child.once("exit", r));
  }
}

test("production Cloud Run mode blocks localhost CORS, slims /health, and protects all private catalog endpoints", async () => {
  await withServer({ K_SERVICE: "gary-dashboards-sync", ALLOW_LOCALHOST_ANY_PORT: "false" }, async (base) => {
    const healthRes = await fetch(`${base}/health`, {
      headers: { Origin: "https://marsind7.github.io" },
    });
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.headers.get("access-control-allow-origin"), "https://marsind7.github.io");
    assert.equal(healthRes.headers.get("cache-control"), "private, no-store");
    assert.equal(healthRes.headers.get("x-content-type-options"), "nosniff");
    assert.match(healthRes.headers.get("x-robots-tag") || "", /noindex/);

    const health = await healthRes.json();
    assert.deepEqual(Object.keys(health).sort(), ["commit", "ok", "service"]);
    assert.equal(health.ok, true);
    assert.equal(health.service, "gary-dashboards-sync");
    assert.equal(health.commit, "test-sec-build");

    // Localhost origin must NOT get CORS header in production mode
    const localCors = await fetch(`${base}/health`, {
      headers: { Origin: "http://localhost:8080" },
    });
    assert.equal(localCors.headers.get("access-control-allow-origin"), null);

    // Arbitrary third-party origin must NOT get CORS header
    const evilCors = await fetch(`${base}/health`, {
      headers: { Origin: "https://evil.example" },
    });
    assert.equal(evilCors.headers.get("access-control-allow-origin"), null);

    // All private catalog, cover, journal, flashcards, cron, state, sync, and island endpoints must fail closed (401)
    const protectedEndpoints = [
      ["GET", "/api/me"],
      ["GET", "/api/maoku/journal"],
      ["GET", "/api/maoku/art/0"],
      ["GET", "/api/flashcards/progress"],
      ["GET", "/api/catalog/books"],
      ["GET", "/api/catalog/cosmic"],
      ["GET", "/api/catalog/music"],
      ["GET", "/api/catalog/steam"],
      ["GET", "/api/catalog/series"],
      ["GET", "/api/catalog/business-english"],
      ["GET", "/api/catalog/books/cover/changan-lizhi.webp"],
      ["GET", "/api/state/books"],
      ["GET", "/api/state/music"],
      ["POST", "/api/sync/apple-music"],
      ["POST", "/api/cron/apple-music"],
      ["POST", "/api/island/parent"],
      ["POST", "/api/island/play"],
      ["POST", "/api/island/expedition"],
      ["POST", "/api/island/join"],
    ];
    for (const [method, apiPath] of protectedEndpoints) {
      const res = await fetch(`${base}${apiPath}`, {
        method,
        redirect: "error",
        headers: method === "POST" ? { "Content-Type": "application/json" } : {},
        body: method === "POST" ? "{}" : undefined,
      });
      assert.equal(res.status, 401, `Expected 401 for ${method} ${apiPath}, got ${res.status}`);
      assert.equal(res.headers.get("cache-control"), "private, no-store");
    }

    // Wrong X-Cron-Token must also fail closed with 401
    const badCron = await fetch(`${base}/api/cron/apple-music`, {
      method: "POST",
      redirect: "error",
      headers: {
        "Content-Type": "application/json",
        "X-Cron-Token": "wrong-token-value",
      },
      body: "{}",
    });
    assert.equal(badCron.status, 401);
    assert.equal(badCron.headers.get("cache-control"), "private, no-store");
  });
});
