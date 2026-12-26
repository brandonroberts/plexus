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

mkdir -p out

echo "==> 1. Workspace check & tests"
blood check
blood test
blood test --seeds 0:8

echo "==> 2. Phase 0 Spike 1: Zero-FFI hot-reload worker supervisor"
blood build spike.hot.supervisor.main --dev -o out/supervisor
blood daemon start
trap 'blood daemon stop >/dev/null 2>&1 || true' EXIT
BLOOD_DAEMON=1 ./out/supervisor "$BLOOD_BIN" "$ROOT_DIR"

echo "==> 3. Phase 0 Spike 2: wasm32-unknown-unknown Fetch ABI"
blood build spike.wasm.root --target wasm32-unknown-unknown --emit cdylib --opt z -o out/nitrox_edge.wasm
node spikes/wasm_abi/verify.mjs out/nitrox_edge.wasm

echo "==> All Phase 0 spikes verified!"
