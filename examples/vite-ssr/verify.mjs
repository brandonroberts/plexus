#!/usr/bin/env node
// End-to-end loopback verification of the Nitrox Blood <-> Vite SSR Service Bridge:
// 1. Starts a local HTTP server mimicking Vite's `/__ssr` middleware (using src/entry-server.ts logic)
// 2. Runs the compiled Blood `example.vite_ssr.main` binary against it over real loopback TCP
// 3. Verifies Nitrox injects the Vite SSR HTML fragment into index.html's `<!--ssr-outlet-->`

import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import http from "node:http";
import { resolve } from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const BRIDGE_BIN = resolve(process.argv[2] ?? "out/example_vite_ssr");
const TMPL_PATH = resolve("examples/vite-ssr/index.html");

const server = http.createServer((req, res) => {
  const url = new URL(req.url ?? "/", "http://127.0.0.1");
  if (url.pathname === "/__ssr") {
    const pathname = url.searchParams.get("path") ?? "/";
    const html = `<main data-ssr="vite"><h1>Nitrox + Vite SSR</h1><p>Rendered path: <code>${pathname}</code></p></main>`;
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    res.end(html);
    return;
  }
  res.writeHead(404);
  res.end("Not Found");
});

await new Promise((r) => server.listen(0, "127.0.0.1", r));
const { port } = server.address();

try {
  const { stdout: out } = await execFileAsync(BRIDGE_BIN, [`http://127.0.0.1:${port}`, "/products/42", TMPL_PATH], {
    encoding: "utf8",
  });
  assert.ok(out.includes("<title>Nitrox + Vite SSR</title>"), `missing title:\n${out}`);
  assert.ok(out.includes('<main data-ssr="vite">'), `missing Vite SSR fragment:\n${out}`);
  assert.ok(out.includes("<code>/products/42</code>"), `missing rendered path:\n${out}`);
  assert.ok(out.includes('<script type="module" src="/src/entry-client.ts"></script>'), `missing client script:\n${out}`);
  console.log("PASS: Nitrox Blood <-> Vite SSR loopback bridge verified!");
} finally {
  server.close();
}
