# Plexus Benchmarks & Verification Report

Measured on **Linux `x86_64`** (Intel Xeon Platinum 8581C, Ubuntu 24.04, Clang 18.1.3, LLD 18.1.3, Blood `v0.0.23`), compared against baseline Nitro `v3.0.26122300` architectural targets.

## Measured Metrics

| Metric | Plexus (Blood `v0.0.23`) | Notes |
|---|---:|---|
| Full CLI + all 15 packages release binary (`out/plexus`) | **934.3 KiB** | Single native executable, zero Node/JS runtime |
| Cold CLI startup (`plexus --version`) | **3.42 ms** | Process spawn + exit |
| Zero-server `plexus fetch GET /api/health` | **3.05 ms** | Full config load + scan + route + HTTP dispatch |
| Live TCP HTTP/1.1 (`plexus serve` + Node `fetch`, 100 reqs) | **1.13 ms/req** | Includes Node client `fetch()` + TCP loopback |
| Edge WASM module (`wasm32-unknown-unknown --opt z`) | **40.5 KiB** raw / **16.6 KiB** gzip | Freestanding (`caps: []`), zero WASI syscalls |
| Edge Web Fetch JS shim (`_plexus_wasm_shim.mjs`) | **2,824 B** raw / **1,045 B** gzip | Works on Cloudflare Workers, Vercel, Netlify, Deno, Node |
| Cold WASM instantiate (`WebAssembly.instantiate`) | **1.47 ms** | Measured in Node 22 V8 |
| Warm WASM Fetch round-trip (1,000x avg) | **39.3 µs/req** | ~25,400 req/s single-threaded across JS<->WASM ABI |
| Incremental dev rebuild (`BLOOD_DAEMON=1 blood build --dev`) | **175–272 ms** (uncached) / **7–10 ms** (cached) | Zero-FFI worker supervisor (`3×` faster than `--emit dylib`) |
| Static route lookup heap allocations | **0 allocs** | Enforced by `@budget(max_heap_allocs: 0)` |

## Verification Matrix

- **Security Audit (`scripts/verify-phase7.sh`):** `0 allow_ffi`, `0 Ffi` blocks in `pkg/`/`apps/`, `0 std.Unsafe`, `0` unseeded `Map.new` (all untrusted maps use `std.SecureMap`).
- **Automated Test Suite (`blood test`):** 44 / 44 passing across all 15 packages, CLI, and spikes.
- **Formal Finite-State Model Checks (`pkg/verify` — `verify.Proof.Proved`):**
  1. `plexus_cache`: Single-flight loader bound (`inflight <= 1`) & SWR consistency.
  2. `plexus_task`: Task deduplication (`running <= 1`) & graceful shutdown drain (`no exit while tasks running`).
  3. `plexus_dev`: `DevAccessGuard` security proof (cross-site never allowed, remote internal `/_vfs/**` & `/_nitro/tasks/**` never allowed even when approved, unapproved remote never allowed).
- **Fault-Injection Tests (`std.sim.SimDisk` / `std.sys.SimFs`):** `plexus_kv` atomic write preserves prior durable value under simulated mid-write `EIO`.
- **Property-Based Tests (`std.Tape`, 32 seeds each):** Router GET/HEAD parity & crash-freedom; WASM binary frame parser crash-freedom on arbitrary random bytes.
- **Differential Live HTTP Parity (`test/parity.mjs`):** 10/10 Nitro v3 HTTP assertions passing against live TCP `out/plexus serve` + 7/7 Core presets verified + WASM Fetch shim verified.
