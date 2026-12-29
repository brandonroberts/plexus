#!/usr/bin/env node
// End-to-end live TCP verification of the REAL compiled Plexus + Vite SSR production server:
// 1. Starts a local HTTP server mimicking Vite's `/__ssr` endpoint (using src/entry-server.ts logic)
// 2. Boots the REAL compiled `examples/vite-ssr/.output/server/plexus-server` native Blood binary
// 3. Verifies live TCP HTTP/1.1 requests:
//    - GET /api/health       -> compiled user api/health.get.blood handler + CORS headers
//    - GET /api/items        -> compiled user api/items.get.blood handler
//    - OPTIONS /api/items    -> 204 CORS preflight from route_rules
//    - GET /_openapi.json    -> generated OpenAPI 3.1 spec
//    - GET /robots.txt       -> static file from .output/public/
//    - GET /products/42      -> index.html shell + live Vite /__ssr fragment injected into <!--ssr-outlet-->
// 4. Optionally verifies the library-level Blood bridge binary (`out/example_vite_ssr`) too.

import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import http from "node:http";
import { resolve } from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const SERVER_BIN = resolve(process.argv[2] ?? "examples/vite-ssr/.output/server/plexus-server");
const BRIDGE_BIN = process.argv[3] ? resolve(process.argv[3]) : null;
const PUBLIC_DIR = resolve("examples/vite-ssr/.output/public");
const TMPL_PATH = resolve("examples/vite-ssr/index.html");

const viteSsrMock = http.createServer((req, res) => {
  const url = new URL(req.url ?? "/", "http://127.0.0.1");
  if (url.pathname === "/__ssr") {
    const pathname = url.searchParams.get("path") ?? "/";
    const html = `<main data-ssr="vite"><h1>Plexus + Vite SSR</h1><p>Rendered path: <code>${pathname}</code></p></main>`;
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    res.end(html);
    return;
  }
  res.writeHead(404);
  res.end("Not Found");
});

await new Promise((r) => viteSsrMock.listen(0, "127.0.0.1", r));
const { port: ssrPort } = viteSsrMock.address();
const ssrUrl = `http://127.0.0.1:${ssrPort}`;

try {
  // Boot the REAL compiled Plexus production server binary on an ephemeral port
  const { port: srvPort, child } = await new Promise((resolveStart, rejectStart) => {
    const proc = spawn(SERVER_BIN, [], {
      env: {
        ...process.env,
        HOST: "127.0.0.1",
        PORT: "0",
        PLEXUS_PUBLIC_DIR: PUBLIC_DIR,
        PLEXUS_SSR_URL: ssrUrl,
        PLEXUS_MAX_REQUESTS: "6",
      },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let buf = "";
    const timer = setTimeout(() => {
      proc.kill("SIGKILL");
      rejectStart(new Error(`Timed out waiting for built server banner. Output: ${buf}`));
    }, 5000);
    proc.stdout.on("data", (chunk) => {
      buf += chunk.toString("utf8");
      const m = buf.match(/http:\/\/127\.0\.0\.1:(\d+)/);
      if (m) {
        clearTimeout(timer);
        resolveStart({ port: Number(m[1]), child: proc });
      }
    });
    proc.stderr.on("data", (chunk) => {
      buf += chunk.toString("utf8");
    });
    proc.on("error", (err) => {
      clearTimeout(timer);
      rejectStart(err);
    });
  });

  const base = `http://127.0.0.1:${srvPort}`;

  // 1. Compiled Blood API handler: GET /api/health
  const rHealth = await fetch(`${base}/api/health`);
  assert.equal(rHealth.status, 200);
  assert.equal(rHealth.headers.get("access-control-allow-origin"), "*");
  assert.equal(rHealth.headers.get("x-powered-by"), "plexus");
  const health = await rHealth.json();
  assert.equal(health.ok, true);
  assert.equal(health.backend, "plexus");
  assert.equal(health.frontend, "vite-ssr");

  // 2. Compiled Blood API handler: GET /api/items
  const rItems = await fetch(`${base}/api/items`);
  assert.equal(rItems.status, 200);
  const items = await rItems.json();
  assert.deepEqual(items.items, ["blood-runtime", "vite-hmr", "ssr-bridge"]);

  // 3. Route rule CORS preflight: OPTIONS /api/items
  const rOpt = await fetch(`${base}/api/items`, { method: "OPTIONS" });
  assert.equal(rOpt.status, 204);
  assert.equal(rOpt.headers.get("access-control-allow-origin"), "*");

  // 4. Generated OpenAPI 3.1 spec: GET /_openapi.json
  const rOa = await fetch(`${base}/_openapi.json`);
  assert.equal(rOa.status, 200);
  const oa = await rOa.json();
  assert.equal(oa.openapi, "3.1.0");

  // 5. Static public asset: GET /robots.txt
  const rRobots = await fetch(`${base}/robots.txt`);
  assert.equal(rRobots.status, 200);
  assert.equal(rRobots.headers.get("x-powered-by"), "plexus-built");
  assert.ok((await rRobots.text()).includes("User-agent: *"));

  // 6. Live SSR page render: GET /products/42 -> index.html + Vite /__ssr fragment
  const rPage = await fetch(`${base}/products/42`);
  assert.equal(rPage.status, 200);
  const html = await rPage.text();
  assert.ok(html.includes("<title>vite-ssr-example</title>"), `missing title:\n${html}`);
  assert.ok(html.includes('<div id="app"><main data-ssr="vite">'), `missing clean de-chunked Vite SSR fragment:\n${html}`);
  assert.ok(html.includes("<code>/products/42</code>"), `missing rendered path:\n${html}`);
  assert.ok(html.includes('<script type="module" src="/src/entry-client.ts"></script>'), `missing client script:\n${html}`);

  await new Promise((res) => child.once("exit", res));

  // Optional: also check the library-level bridge binary if provided
  if (BRIDGE_BIN) {
    const { stdout: out } = await execFileAsync(BRIDGE_BIN, [ssrUrl, "/products/42", TMPL_PATH], {
      encoding: "utf8",
    });
    assert.ok(out.includes('<main data-ssr="vite">'), `bridge missing SSR fragment:\n${out}`);
  }

  console.log("PASS: Real built Plexus production server + Vite SSR bridge verified (6/6 live TCP checks)!");
} finally {
  viteSsrMock.close();
}
