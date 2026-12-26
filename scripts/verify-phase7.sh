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

echo "==> 1. Security Audit: Zero allow_ffi, Zero Ffi blocks, Zero std.Unsafe, Zero unseeded Map in pkg/ and apps/"
if find pkg apps -name 'package.blood' -print0 | xargs -0 grep -nE 'allow_ffi\s*:|Ffi\s*\{'; then
  echo "FAIL: forbidden allow_ffi or Ffi block found in pkg/ or apps/ package.blood" >&2
  exit 1
fi
if grep -rnE '(needs|provide)\s*\{[^}]*std\.Unsafe' pkg/ apps/; then
  echo "FAIL: forbidden std.Unsafe usage found in pkg/ or apps/" >&2
  exit 1
fi
if grep -rnE '\bMap\.new\b' pkg/ apps/; then
  echo "FAIL: unseeded Map.new found in pkg/ or apps/; use std.SecureMap" >&2
  exit 1
fi
echo "OK: 0 allow_ffi, 0 Ffi blocks, 0 std.Unsafe, 0 unseeded Map.new across pkg/ and apps/"

echo "==> 2. Full Workspace Check, Unit Tests, Model Checks, and 32-Seed Property Tests"
blood check
blood test
blood test --seeds 0:32

echo "==> 3. Build Release Native CLI Binary (out/nitrox) & Edge WASM Module (out/nitrox_edge.wasm)"
mkdir -p out
blood build nitrox.cli.main --release -o out/nitrox
blood build spike.wasm.root --target wasm32-unknown-unknown --emit cdylib --opt z -o out/nitrox_edge.wasm

echo "==> 4. Run Phase 7 End-to-End CLI, Live TCP HTTP/1.1 Parity & Benchmark Suite"
node test/parity.mjs out/nitrox out/nitrox_edge.wasm

echo "==> Phase 7 Verification Complete!"
