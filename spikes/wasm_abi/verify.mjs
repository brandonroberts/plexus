#!/usr/bin/env node
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { createNitroxFetch } from "./shim.mjs";

const wasmPath = process.argv[2] ?? "out/nitrox_edge.wasm";
const wasmBytes = readFileSync(wasmPath);
const shimBytes = readFileSync(new URL("./shim.mjs", import.meta.url));
const gzWasm = gzipSync(wasmBytes, { level: 9 });
const gzShim = gzipSync(shimBytes, { level: 9 });

console.log(`WASM raw:  ${(wasmBytes.length / 1024).toFixed(1)} KiB`);
console.log(`WASM gzip: ${(gzWasm.length / 1024).toFixed(1)} KiB`);
console.log(`Shim raw:  ${shimBytes.length} B (gzip: ${gzShim.length} B)`);

const t0 = performance.now();
const fetchApp = await createNitroxFetch(wasmBytes);
const coldMs = performance.now() - t0;

// 1. GET /
const r1 = await fetchApp(new Request("https://edge.nitrox.dev/"));
assert.equal(r1.status, 200);
assert.equal(r1.headers.get("x-powered-by"), "nitrox-blood-wasm");
const j1 = await r1.json();
assert.deepEqual(j1, {
  framework: "nitrox",
  greeting: "hello from blood wasm",
  runtime: "wasm32-unknown-unknown",
});

// 2. GET /api/hello/:name
const r2 = await fetchApp(new Request("https://edge.nitrox.dev/api/hello/nitrox"));
assert.equal(r2.status, 200);
assert.equal((await r2.json()).greeting, "hello, nitrox!");

// 3. HEAD /api/hello/:name
const r3 = await fetchApp(new Request("https://edge.nitrox.dev/api/hello/nitrox", { method: "HEAD" }));
assert.equal(r3.status, 200);
assert.equal(await r3.text(), "");

// 4. DELETE /api/hello/:name -> 405 + Allow
const r4 = await fetchApp(new Request("https://edge.nitrox.dev/api/hello/nitrox", { method: "DELETE" }));
assert.equal(r4.status, 405);
assert.equal(r4.headers.get("allow"), "GET, HEAD");

// 5. POST /api/echo
const payload = JSON.stringify({ ok: true, engine: "blood" });
const r5 = await fetchApp(new Request("https://edge.nitrox.dev/api/echo", {
  method: "POST",
  body: payload,
}));
assert.equal(r5.status, 200);
assert.equal(await r5.text(), payload);

// 6. GET /missing -> 404
const r6 = await fetchApp(new Request("https://edge.nitrox.dev/missing"));
assert.equal(r6.status, 404);
assert.equal((await r6.json()).error, "Not Found");

// Warm latency check (1,000 requests)
const w0 = performance.now();
for (let i = 0; i < 1000; i++) {
  const res = await fetchApp(new Request("https://edge.nitrox.dev/api/hello/world"));
  assert.equal(res.status, 200);
}
const warmUs = ((performance.now() - w0) * 1000) / 1000;

console.log(`Cold WASM instantiate: ${coldMs.toFixed(2)} ms`);
console.log(`Warm Fetch round-trip (1000x avg): ${warmUs.toFixed(1)} us/req`);
console.log("PASS: all WASM Fetch ABI assertions succeeded");
