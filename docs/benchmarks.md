# Plexus Benchmarks & Verification Report

Measured head-to-head on **Linux `x86_64`** (4-vCPU Intel Xeon Platinum 8581C, Ubuntu 24.04, Clang 18.1.3, LLD 18.1.3, Blood `v0.0.23`) comparing **Plexus** (`plexus-server` compiled with `std.sys.Poll` `epoll`/`kqueue` non-blocking HTTP/1.1 Keep-Alive + multi-core `SO_REUSEPORT`) directly against the **latest stable npm releases of Nitro**:
- **`nitro@3.0.26123000`** (`latest` Nitro v3, `rolldown 1.6.0`, `node-server`, Node.js `v22.23.5`)
- **`nitropack@2.14.0`** (`latest` Nitro v2, `node-server`, Node.js `v22.23.5`)

All servers ran identical routes (`/api/health`, `/api/users/[id]`, `/api/docs/[...slug]` + `/api/**` CORS rules).

## Head-to-Head: Plexus vs `nitro@3.0.26123000` vs `nitropack@2.14.0`

Sequential tests used a single persistent HTTP/1.1 Keep-Alive connection (2,000 reqs); concurrent tests used Node.js `worker_threads` with persistent `http.Agent({ keepAlive: true })` pools on `/api/users/42`.

| Metric | Plexus (1-core `epoll`) | Plexus (4-core `SO_REUSEPORT`) | `nitro@3.0.26123000` (v3 latest) | `nitropack@2.14.0` (v2 latest) | Plexus vs v3 / v2 |
|---|---:|---:|---:|---:|---|
| **Server artifact size** | **483 KiB** ELF | **483 KiB** ELF | **123 KiB** JS (`34.1 KiB` gz) + **120 MiB** Node | **163 KiB** JS (`40.8 KiB` gz) + **120 MiB** Node | **~250× smaller** self-contained |
| **Cold start to first HTTP 200** (5-run avg) | **8.37 ms** | **5.36 ms** | **80.56 ms** | **87.08 ms** | **15.0×** / **16.2×** faster |
| **Idle Memory (`VmRSS`)** | **1.26 MiB** | **1.56 MiB** | **40.84 MiB** | **41.16 MiB** | **32×** / **33×** lower |
| **Loaded Memory (`VmRSS`, 40k reqs @ 64c)** | **1.93 MiB** | **2.18 MiB** | **51.15 MiB** | **105.57 MiB** | **26.5×** / **54.7×** lower |
| **1 conn Keep-Alive (2k reqs, `/api/health`)** | **7,269 req/s** (`92.7 µs` p50) | **13,223 req/s** (`63.3 µs` p50 · `232 µs` p99) | **6,655 req/s** (`105.6 µs` p50 · `656 µs` p99) | **5,115 req/s** (`130.3 µs` p50 · `897 µs` p99) | **1.99×** / **2.59×** req/s |
| **1 conn Keep-Alive (2k reqs, `/api/users/42`)** | **8,591 req/s** (`81.8 µs` p50) | **12,299 req/s** (`64.1 µs` p50 · `344 µs` p99) | **7,476 req/s** (`96.8 µs` p50 · `586 µs` p99) | **6,016 req/s** (`108.1 µs` p50 · `656 µs` p99) | **1.65×** / **2.04×** req/s |
| **16 conns Keep-Alive (20k reqs, 2 workers)** | **24,370 req/s** (`370 µs` p50 · `4.29 ms` p99) | **25,449 req/s** (`410 µs` p50 · `3.49 ms` p99) | **20,675 req/s** (`528 µs` p50 · `3.55 ms` p99) | **17,011 req/s** (`592 µs` p50 · `4.56 ms` p99) | **1.23×** / **1.50×** req/s |
| **64 conns Keep-Alive (40k reqs, 4 workers)** | **39,627 req/s** (`975 µs` p50 · `7.27 ms` p99) | **33,785 req/s** (`940 µs` p50 · `10.64 ms` p99) | **27,123 req/s** (`1,765 µs` p50 · `8.41 ms` p99) | **21,362 req/s** (`2,223 µs` p50 · `9.82 ms` p99) | **1.46×** / **1.86×** req/s |

> Note: On a 4-vCPU VM shared between the server and a 4-worker load generator, 1-core `epoll` leaves 3 cores for the client and reaches **39,627 req/s** (`1.93 MiB` RSS); `PLEXUS_WORKERS` defaults to `std.tasks.Tasks.width()` with `SO_REUSEPORT` when binding a fixed port (`PORT > 0`) for dedicated multi-core production hosts.

## CLI, WASM Edge & Build Toolchain Metrics

| Metric | Plexus (Blood `v0.0.23`) | Notes |
|---|---:|---|
| Full CLI + all 15 packages release binary (`out/plexus`) | **1,177.9 KiB** | Single native executable, zero Node/JS runtime |
| Standalone built app server (`examples/api-routes`) | **483.0 KiB** | Includes routes, CORS/route rules, OpenAPI 3.1, `epoll` + `SO_REUSEPORT` |
| Cold CLI startup (`plexus --version`) | **3.2–3.7 ms** | Process spawn + exit |
| Zero-server `plexus fetch GET /api/health` | **2.8–3.1 ms** | Full config load + scan + route + HTTP dispatch |
| Edge WASM module (`examples/cloudflare-wasm`, `--opt z`) | **33.6 KiB** raw / **14.7 KiB** gzip | Freestanding (`caps: []`), zero WASI syscalls (`40.5 KiB / 16.6 KiB` full spike) |
| Edge Web Fetch JS shim (`_plexus_wasm_shim.mjs`) | **2,853 B** raw / **1,029 B** gzip | Works on Cloudflare Workers, Vercel, Netlify, Deno, Node |
| Cold WASM instantiate (`WebAssembly.instantiate`) | **1.29 ms** | Measured in Node 22 V8 |
| Warm WASM Fetch round-trip (1,000x avg) | **38.7 µs/req** | ~25,800 req/s single-threaded across JS↔WASM ABI |
| Incremental dev rebuild (`BLOOD_DAEMON=1 blood build --dev`) | **175–272 ms** (uncached) / **7–10 ms** (cached) | Zero-FFI worker supervisor (`3×` faster than `--emit dylib`) |
| Static route lookup heap allocations | **0 allocs** | Enforced by `@budget(max_heap_allocs: 0)` |

## Verification Matrix

- **Security Audit (`scripts/verify-phase7.sh`):** `0 allow_ffi`, `0 Ffi` blocks in `pkg/`/`apps/` manifests, `0 std.Unsafe`, `0` unseeded `Map.new` (all untrusted maps use `std.SecureMap`).
- **Automated Test Suite (`blood test`):** **50 / 50** passing across all 15 packages, CLI, spikes, and Blood examples.
- **Formal Finite-State Model Checks (`pkg/verify` — `verify.Proof.Proved`):**
  1. `plexus_cache`: Single-flight loader bound (`inflight <= 1`) & SWR consistency.
  2. `plexus_task`: Task deduplication (`running <= 1`) & graceful shutdown drain (`no exit while tasks running`).
  3. `plexus_dev`: `DevAccessGuard` security proof (cross-site never allowed, remote internal `/_vfs/**` & `/_nitro/tasks/**` never allowed even when approved, unapproved remote never allowed).
- **Fault-Injection Tests (`std.sim.SimDisk` / `std.sys.SimFs`):** `plexus_kv` atomic write preserves prior durable value under simulated mid-write `EIO`.
- **Property-Based Tests (`std.Tape`, 32 seeds each):** Router GET/HEAD parity & crash-freedom; WASM binary frame parser crash-freedom on arbitrary random bytes.
- **Differential Live HTTP Parity (`test/parity.mjs`):** 10/10 Nitro v3 HTTP assertions passing against live TCP `out/plexus serve` + 7/7 Core presets verified + real compiled `plexus-server`, `bootstrap`, and `plexus_edge.wasm` verified.
- **All 9 Live Examples (`examples/verify-examples.sh`):** Verified end-to-end including compiled `plexus-server` live TCP keep-alive tests and Vite SSR chunked-response injection.
