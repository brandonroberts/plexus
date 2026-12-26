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
rm -rf /tmp/nitrox-example-kv

echo "==> 3. Verify convention app examples via compiled nitrox CLI"
mkdir -p out
if [ ! -x out/nitrox ]; then
  blood build nitrox.cli.main --release -o out/nitrox
fi

# hello-world
./out/nitrox build examples/hello-world
./out/nitrox fetch GET / --dir examples/hello-world | grep -q "HTTP/1.1 200 OK"
test -f examples/hello-world/.output/public/index.html

# api-routes
./out/nitrox build examples/api-routes
./out/nitrox fetch GET /api/health --dir examples/api-routes | grep -q "HTTP/1.1 200 OK"
./out/nitrox fetch GET /api/users/42 --dir examples/api-routes | grep -q '"id":"42"'
./out/nitrox fetch DELETE /api/health --dir examples/api-routes | grep -q "HTTP/1.1 405 Method Not Allowed"
./out/nitrox fetch GET /_openapi.json --dir examples/api-routes | grep -q '"openapi":"3.1.0"'

# cloudflare-wasm
./out/nitrox build examples/cloudflare-wasm --preset cloudflare
test -f examples/cloudflare-wasm/.output/wrangler.json
test -f examples/cloudflare-wasm/.output/server/_nitrox_wasm_shim.mjs
test -f examples/cloudflare-wasm/.output/public/robots.txt

# vite-ssr (Nitrox API + live loopback Blood <-> Vite SSR bridge)
./out/nitrox build examples/vite-ssr
./out/nitrox fetch GET /api/items --dir examples/vite-ssr | grep -q "HTTP/1.1 200 OK"
./out/nitrox fetch GET /_openapi.json --dir examples/vite-ssr | grep -q '"openapi":"3.1.0"'
blood build example.vite_ssr.main --dev -o out/example_vite_ssr
node examples/vite-ssr/verify.mjs out/example_vite_ssr

echo "==> All 9 Nitrox examples verified!"
