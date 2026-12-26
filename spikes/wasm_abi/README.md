# Phase 0 Spike 2: WebAssembly Edge Fetch ABI (`wasm32-unknown-unknown`)

## Findings (Blood `v0.0.23`, `--target wasm32-unknown-unknown --emit cdylib --opt z`)

| Metric | Measured Result |
|---|---:|
| Compiled `.wasm` size (raw) | **40.5 KiB** |
| Compiled `.wasm` size (`gzip -9`) | **16.6 KiB** |
| Web Fetch JS shim ([`shim.mjs`](shim.mjs)) | **2,824 B** raw (**1,045 B** gzipped) |
| Cold `WebAssembly.instantiate` | **1.85 ms** |
| Warm Fetch round-trip (1,000x avg, incl. `Request`/`Response`/`Headers`) | **43.8 µs/req** |
| Host imports / WASI syscalls required | **0** (freestanding `caps: []`) |
| `std.Unsafe` / raw pointer dereferences in Blood code | **0** (bounds-checked `[u8]` / `mut [u8]` slice ABI) |

## Go / No-Go Decision

- **GO: `wasm32-unknown-unknown` (`--emit cdylib --opt z`) + Binary Fetch ABI** for all Tier 3 edge presets (`cloudflare`, `vercel`, `netlify`, `deno`, etc.).
- Zero dependency on `wasm32-wasip1` syscalls; Blood's safe `[u8]` / `mut [u8]` WASM export ABI eliminates `std.Unsafe` completely while keeping gzipped bundle size at ~16.6 KiB + ~1 KiB shim.

## Files

- `package.blood` — Freestanding package (`caps: []`) exporting `nitrox_*` symbols.
- `handler.blood` — Binary request/response frame codec, dynamic param routing, `HEAD`/`405 Allow`/`404`, `@derive(std.Json)` responses, and native unit tests.
- `shim.mjs` — Standard Web Fetch API (`fetch(Request) -> Response`) bridge using `blood_alloc`/`blood_free`.
- `verify.mjs` — End-to-end test and size/latency benchmark runner (Node 22+, zero npm deps).
