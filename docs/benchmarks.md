# Plexus Benchmarks & Verification Report

Measured head-to-head on **Linux `x86_64`** (4-vCPU Intel Xeon Platinum 8581C, Ubuntu 24.04, Clang 18.1.3, LLD 18.1.3, Blood `v0.0.23`) comparing **Plexus** (`plexus-server` compiled with `std.sys.Poll` `epoll`/`kqueue` non-blocking HTTP/1.1 Keep-Alive + multi-core `SO_REUSEPORT`) directly against **Nitro `v3.0.26122300`** (`rolldown 1.6.0`, `node-server`, Node.js `v22.23.5`) running identical routes (`/api/health`, `/api/users/[id]`, `/api/docs/[...slug]` + `/api/**` CORS rules).

## Head-to-Head: Plexus vs Nitro `v3.0.26122300` (Same Machine)

Parallel load tests used Node.js `worker_threads` with persistent HTTP/1.1 Keep-Alive pools (`http.Agent({ keepAlive: true })`) on `/api/users/42`.

| Metric | Plexus (1-core `epoll`) | Plexus (4-core `SO_REUSEPORT`) | Nitro `v3.0.26122300` (Node 22) | Plexus Advantage |
|---|---:|---:|---:|---|
| **Deployable footprint** | **483 KiB** ELF | **483 KiB** ELF | **122 KiB** JS + **120 MiB** Node binary | **~250× smaller** self-contained binary |
| **Cold start to first HTTP 200** (5-run avg) | **6.69 ms** | **5.16 ms** | **86.24 ms** | **16.7× faster** cold boot |
| **Idle Memory (`VmRSS`)** | **1.26 MiB** | **1.52 MiB** | **39.48 MiB** | **~31× lower** idle RSS |
| **Loaded Memory (`VmRSS`, 40k reqs @ 64c)** | **1.91 MiB** | **2.17 MiB** | **51.73 MiB** | **~27× lower** loaded RSS |
| **1 conn Keep-Alive (in-process, 2k reqs, `/api/health`)** | **7,685 req/s** (`95.6 µs` p50) | **14,413 req/s** (`59.6 µs` p50 · `153 µs` p99) | **6,453 req/s** (`113.5 µs` p50 · `658 µs` p99) | **2.23× higher** req/s · **4.3× lower** p99 |
| **1 conn Keep-Alive (worker, 2k reqs, `/api/users/42`)** | **5,917 req/s** (`96.7 µs` p50 · `523 µs` p99) | **6,263 req/s** (`92.6 µs` p50 · `479 µs` p99) | **3,722 req/s** (`152.2 µs` p50 · `850 µs` p99) | **1.68× higher** req/s · **~44% lower** p99 |
| **16 conns Keep-Alive (20k reqs, 2 workers)** | **25,350 req/s** (`411 µs` p50 · `3.34 ms` p99) | **25,388 req/s** (`397 µs` p50 · `3.51 ms` p99) | **20,277 req/s** (`507 µs` p50 · `4.10 ms` p99) | **1.25× higher** req/s · **~22% lower** p50 |
| **64 conns Keep-Alive (40k reqs, 4 workers)** | **36,763 req/s** (`990 µs` p50 · `7.69 ms` p99) | **32,751 req/s** (`950 µs` p50 · `10.95 ms` p99) | **28,518 req/s** (`1,596 µs` p50 · `8.30 ms` p99) | **1.29× higher** req/s · **~40% lower** p50 |

> Note: On a 4-vCPU VM shared between the server and a 4-worker load generator, 1-core `epoll` leaves 3 cores for the client and reaches **36,763 req/s** (`1.91 MiB` RSS); `PLEXUS_WORKERS` defaults to `std.tasks.Tasks.width()` with `SO_REUSEPORT` when binding a fixed port (`PORT > 0`) for dedicated multi-core production hosts.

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
