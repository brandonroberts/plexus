#!/usr/bin/env node
// Plexus Phase 7: End-to-End CLI, Live TCP HTTP/1.1 Parity & Benchmark Suite
// Verifies Nitro v3.0.26122300 HTTP semantics against the compiled native `out/plexus` binary
// and the compiled `wasm32-unknown-unknown` edge module (`out/plexus_edge.wasm`).

import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { gzipSync } from "node:zlib";

const PLEXUS_BIN = resolve(process.argv[2] ?? "out/plexus");
const WASM_PATH = resolve(process.argv[3] ?? "out/plexus_edge.wasm");

function runCli(args, cwd) {
  return execFileSync(PLEXUS_BIN, args, { cwd, encoding: "utf8" });
}

const work = mkdtempSync(join(tmpdir(), "plexus-parity-"));
const appDir = join(work, "demo-app");

try {
  // 1. Binary size & cold startup
  const binSize = statSync(PLEXUS_BIN).size;
  const tVer0 = performance.now();
  const verOut = runCli(["--version"], work).trim();
  const coldCliMs = performance.now() - tVer0;
  assert.equal(verOut, "plexus 3.0.0-blood");

  // 2. `plexus create`
  const createOut = runCli(["create", appDir], work);
  assert.ok(createOut.includes("Created Plexus project"));
  assert.ok(existsSync(join(appDir, "plexus.toml")));

  // 3. `plexus build` across all Core 7 presets (real native/Lambda/WASM compiles + manifest checks)
  for (const preset of ["standard", "aws-lambda", "cloudflare", "static"]) {
    const out = runCli(["build", appDir, "--preset", preset], work);
    assert.ok(out.includes(`preset:      ${preset}`), `expected preset ${preset} in output:\n${out}`);
  }
  for (const preset of ["docker", "vercel", "netlify"]) {
    const out = runCli(["build", appDir, "--preset", preset, "--no-compile"], work);
    assert.ok(out.includes(`preset:      ${preset}`), `expected preset ${preset} in output:\n${out}`);
  }
  assert.ok(existsSync(join(appDir, ".output/nitro.json")));
  assert.ok(existsSync(join(appDir, ".output/public/index.html")));
  assert.ok(existsSync(join(appDir, ".output/server/plexus-server")));
  assert.ok(existsSync(join(appDir, ".output/server/bootstrap")));
  assert.ok(existsSync(join(appDir, ".output/server/plexus_edge.wasm")));
  assert.ok(existsSync(join(appDir, ".output/wrangler.json")));
  assert.ok(existsSync(join(appDir, ".output/.vercel/output/config.json")));
  assert.ok(existsSync(join(appDir, ".output/Dockerfile")));
  assert.ok(existsSync(join(appDir, ".output/template.yaml")));
  assert.ok(existsSync(join(appDir, ".output/tls-proxy/Caddyfile")));
  assert.ok(existsSync(join(appDir, ".output/server/_plexus_wasm_shim.mjs")));

  // 4. `plexus fetch`, `task`, `approve`, `deploy`, `docs`
  const tFetch0 = performance.now();
  const fetchOut = runCli(["fetch", "GET", "/api/health", "--dir", appDir], work);
  const fetchMs = performance.now() - tFetch0;
  assert.ok(fetchOut.includes("HTTP/1.1 200 OK"));
  assert.ok(fetchOut.includes("\"engine\":\"plexus\""));

  const taskList = runCli(["task", "list", appDir], work);
  assert.ok(taskList.includes("db:migrate"));
  const taskRun = runCli(["task", "run", "db:migrate", appDir], work);
  assert.ok(taskRun.includes("completed"));

  const approveOut = runCli(["approve", "10.0.0.42", appDir], work);
  assert.ok(approveOut.includes("10.0.0.42"));
  assert.ok(readFileSync(join(appDir, ".plexus/dev-grants.txt"), "utf8").includes("10.0.0.42"));

  const deployOut = runCli(["deploy", appDir, "--preset", "cloudflare"], work);
  assert.ok(deployOut.includes("wrangler deploy"));

  const docsOut = runCli(["docs", "security"], work);
  assert.ok(docsOut.includes("std.SecureMap"));

  // 5. Live TCP HTTP/1.1 server parity test (ephemeral port 0, auto-exits after N requests!)
  const TOTAL_REQS = 110; // 10 parity assertions + 100 benchmark requests
  const port = await new Promise((resolve, reject) => {
    const child = spawn(PLEXUS_BIN, ["serve", appDir, "--port", "0", "--max-requests", String(TOTAL_REQS)], {
      cwd: work,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let buf = "";
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      reject(new Error(`Timed out waiting for plexus serve banner. Output: ${buf}`));
    }, 5000);
    child.stdout.on("data", (chunk) => {
      buf += chunk.toString("utf8");
      const m = buf.match(/http:\/\/127\.0\.0\.1:(\d+)/);
      if (m) {
        clearTimeout(timer);
        resolve({ port: Number(m[1]), child });
      }
    });
    child.stderr.on("data", (chunk) => { buf += chunk.toString("utf8"); });
    child.on("error", (err) => { clearTimeout(timer); reject(err); });
  });

  const base = `http://127.0.0.1:${port.port}`;

  // Parity Check 1: GET / -> 200 HTML
  const p1 = await fetch(`${base}/`);
  assert.equal(p1.status, 200);
  assert.ok((await p1.text()).includes("Plexus"));

  // Parity Check 2: GET /api/health -> 200 JSON + CORS + rule header
  const p2 = await fetch(`${base}/api/health`);
  assert.equal(p2.status, 200);
  assert.equal(p2.headers.get("access-control-allow-origin"), "*");
  assert.equal(p2.headers.get("x-powered-by"), "plexus");
  assert.equal((await p2.json()).engine, "plexus");

  // Parity Check 3: OPTIONS /api/health -> 204 CORS preflight
  const p3 = await fetch(`${base}/api/health`, { method: "OPTIONS" });
  assert.equal(p3.status, 204);
  assert.equal(p3.headers.get("access-control-allow-origin"), "*");

  // Parity Check 4: HEAD /api/health -> 200 empty body
  const p4 = await fetch(`${base}/api/health`, { method: "HEAD" });
  assert.equal(p4.status, 200);
  assert.equal(await p4.text(), "");

  // Parity Check 5: DELETE /api/health -> 405 Method Not Allowed + Allow: GET, HEAD
  const p5 = await fetch(`${base}/api/health`, { method: "DELETE" });
  assert.equal(p5.status, 405);
  assert.equal(p5.headers.get("allow"), "GET, HEAD");

  // Parity Check 6: GET /_openapi.json -> 200 OpenAPI 3.1 JSON
  const p6 = await fetch(`${base}/_openapi.json`);
  assert.equal(p6.status, 200);
  const oa = await p6.json();
  assert.equal(oa.openapi, "3.1.0");
  assert.equal(oa.info.title, "My Plexus API");

  // Parity Check 7: Static file GET /robots.txt -> 200 + ETag
  const p7 = await fetch(`${base}/robots.txt`);
  assert.equal(p7.status, 200);
  const etag = p7.headers.get("etag");
  assert.ok(etag && etag.length > 2);
  assert.ok((await p7.text()).includes("User-agent: *"));

  // Parity Check 8: Conditional GET /robots.txt with If-None-Match -> 304 Not Modified
  const p8 = await fetch(`${base}/robots.txt`, { headers: { "If-None-Match": etag } });
  assert.equal(p8.status, 304);

  // Parity Check 9: Range GET /robots.txt -> 206 Partial Content
  const p9 = await fetch(`${base}/robots.txt`, { headers: { Range: "bytes=0-9" } });
  assert.equal(p9.status, 206);
  assert.equal(await p9.text(), "User-agent");

  // Parity Check 10: 404 JSON error shape matching Nitro v3
  const p10 = await fetch(`${base}/does-not-exist`);
  assert.equal(p10.status, 404);
  const e404 = await p10.json();
  assert.equal(e404.error, true);
  assert.equal(e404.statusCode, 404);

  // Live TCP native throughput benchmark (100 sequential requests)
  const b0 = performance.now();
  for (let i = 0; i < 100; i++) {
    const r = await fetch(`${base}/api/health`);
    assert.equal(r.status, 200);
    await r.arrayBuffer();
  }
  const tcpMs = performance.now() - b0;
  const tcpAvgUs = (tcpMs * 1000) / 100;

  await new Promise((res) => port.child.once("exit", res));

  // 6. Verify emitted WASM shim works with real compiled WASM module!
  const { createPlexusFetch } = await import(join(appDir, ".output/server/_plexus_wasm_shim.mjs"));
  const wasmBytes = readFileSync(WASM_PATH);
  const gzWasm = gzipSync(wasmBytes, { level: 9 });
  const wFetch = await createPlexusFetch(wasmBytes);
  const wr = await wFetch(new Request("https://edge.plexus.dev/api/hello/parity"));
  assert.equal(wr.status, 200);
  assert.equal((await wr.json()).greeting, "hello, parity!");

  console.log("=== Plexus Phase 7 Parity & Benchmark Summary ===");
  console.log(`Native CLI binary size:     ${(binSize / 1024).toFixed(1)} KiB`);
  console.log(`Native CLI cold startup:    ${coldCliMs.toFixed(2)} ms`);
  console.log(`In-process plexus fetch:    ${fetchMs.toFixed(2)} ms`);
  console.log(`Live TCP HTTP/1.1 avg:      ${tcpAvgUs.toFixed(1)} us/req (100 reqs in ${tcpMs.toFixed(1)} ms)`);
  console.log(`Edge WASM bundle (opt z):   ${(wasmBytes.length / 1024).toFixed(1)} KiB raw / ${(gzWasm.length / 1024).toFixed(1)} KiB gzip`);
  console.log("PASS: 10/10 Nitro v3 HTTP parity checks + 7/7 Core preset builds + WASM shim verified!");
} finally {
  rmSync(work, { recursive: true, force: true });
}
