#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

BLOOD_BIN="$(command -v blood || echo "$HOME/.local/blood/blood")"
if [ ! -x "$BLOOD_BIN" ]; then
  echo "error: blood binary not found" >&2
  exit 1
fi
export PATH="$(dirname "$BLOOD_BIN"):$PATH"

echo "==> 1. Type-check & test all 6 Blood runtime examples"
blood check \
  examples/cached-handler \
  examples/kv-and-database \
  examples/runtime-config \
  examples/tasks-and-cron \
  examples/tracing-and-ssr \
  examples/vite-ssr
blood test \
  examples/cached-handler \
  examples/kv-and-database \
  examples/runtime-config \
  examples/tasks-and-cron \
  examples/tracing-and-ssr \
  examples/vite-ssr

echo "==> 2. Run all 5 standalone Blood runtime examples live"
blood run example.cache.main
blood run example.kv_db.main
blood run example.runtime_config.main
blood run example.tasks.main
blood run example.tracing_ssr.main
rm -rf /tmp/plexus-example-kv

echo "==> 3. Build & verify REAL standalone compiled servers for convention app examples"
mkdir -p out
if [ ! -x out/plexus ]; then
  blood build plexus.cli.main --release -o out/plexus
fi

# hello-world (real compiled native server binary)
./out/plexus build examples/hello-world
test -x examples/hello-world/.output/server/plexus-server
test -f examples/hello-world/.output/public/index.html
./out/plexus fetch GET / --dir examples/hello-world | grep -q "HTTP/1.1 200 OK"

# api-routes (real compiled native server binary tested live over TCP)
./out/plexus build examples/api-routes
test -x examples/api-routes/.output/server/plexus-server
node -e '
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import http from "node:http";
const { port, child } = await new Promise((res, rej) => {
  const p = spawn("./examples/api-routes/.output/server/plexus-server", [], {
    env: { ...process.env, HOST: "127.0.0.1", PORT: "0", PLEXUS_MAX_REQUESTS: "21" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let out = "";
  p.stdout.on("data", (c) => {
    out += c.toString("utf8");
    const m = out.match(/http:\/\/127\.0\.0\.1:(\d+)/);
    if (m) res({ port: Number(m[1]), child: p });
  });
  p.stderr.on("data", (c) => { out += c.toString("utf8"); });
  p.on("error", rej);
});
const base = `http://127.0.0.1:${port}`;
assert.equal((await (await fetch(`${base}/api/health`)).json()).service, "api-routes-demo");
assert.equal((await (await fetch(`${base}/api/users/42`)).json()).id, "42");
assert.equal((await (await fetch(`${base}/api/docs/guides/routing`)).json()).docs_slug, "guides/routing");
assert.equal((await fetch(`${base}/api/health`, { method: "DELETE" })).status, 405);
assert.equal((await (await fetch(`${base}/_openapi.json`)).json()).openapi, "3.1.0");
// Verify 16 concurrent HTTP/1.1 Keep-Alive requests on epoll server
const agent = new http.Agent({ keepAlive: true, maxSockets: 8 });
await Promise.all(Array.from({ length: 16 }, (_, i) => new Promise((res, rej) => {
  const req = http.request({ hostname: "127.0.0.1", port, path: `/api/users/${i}`, agent }, (r) => {
    let body = "";
    r.on("data", (c) => (body += c));
    r.on("end", () => {
      assert.equal(r.statusCode, 200);
      assert.equal(JSON.parse(body).id, String(i));
      res();
    });
  });
  req.on("error", rej);
  req.end();
})));
agent.destroy();
await new Promise((r) => child.once("exit", r));
console.log("PASS: api-routes compiled epoll keep-alive server verified (5 route checks + 16 concurrent keep-alive reqs)!");
'

# cloudflare-wasm (real compiled wasm32-unknown-unknown module executed via emitted JS Fetch shim)
./out/plexus build examples/cloudflare-wasm --preset cloudflare
test -f examples/cloudflare-wasm/.output/wrangler.json
test -f examples/cloudflare-wasm/.output/server/_plexus_wasm_shim.mjs
test -f examples/cloudflare-wasm/.output/server/plexus_edge.wasm
test -f examples/cloudflare-wasm/.output/public/robots.txt
node -e '
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
const { createPlexusFetch } = await import(resolve("examples/cloudflare-wasm/.output/server/_plexus_wasm_shim.mjs"));
const wasm = readFileSync(resolve("examples/cloudflare-wasm/.output/server/plexus_edge.wasm"));
const handle = await createPlexusFetch(wasm);
const r1 = await handle(new Request("https://edge.plexus.dev/api/hello/edge"));
assert.equal(r1.status, 200);
assert.equal((await r1.json()).greeting, "Hello edge from Blood WASM!");
const r2 = await handle(new Request("https://edge.plexus.dev/"));
assert.equal(r2.status, 200);
assert.ok((await r2.text()).includes("Cloudflare Workers (WASM)"));
console.log("PASS: cloudflare-wasm compiled plexus_edge.wasm verified via _plexus_wasm_shim.mjs!");
'

# vite-ssr (real compiled native server binary + live loopback Blood <-> Vite SSR bridge)
./out/plexus build examples/vite-ssr
test -x examples/vite-ssr/.output/server/plexus-server
blood build example.vite_ssr.main --dev -o out/example_vite_ssr
node examples/vite-ssr/verify.mjs examples/vite-ssr/.output/server/plexus-server out/example_vite_ssr

echo "==> All 9 Plexus examples (including compiled native & WASM servers) verified!"
