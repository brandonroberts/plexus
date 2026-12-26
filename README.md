# Nitrox

Universal server framework rewritten in [Blood](https://blood-lang.org) (`v0.0.23`), based on **Nitro `v3.0.26122300`**.

## Architecture

- **Pure Blood-Native:** CLI (`nitrox`), config resolver (`nitrox.toml`), filesystem scanner, AOT router & codegen, HTTP runtime, caching, KV, SQL, tasks, dev server, prerenderer, preset emitters, and user routes/handlers are written in Blood.
- **Core 7 Presets First:** `standard`, Docker/musl, `aws-lambda`, `cloudflare`, `vercel`, `netlify`, `_static`, expanding to all 28 Nitro v3 presets in Phase 7.
- **Zero-FFI Production TLS Boundary:** No `allow_ffi` or `std.Unsafe` in production Nitrox packages; production deployments terminate TLS at a reverse proxy or edge load balancer until Blood's cryptography and TLS packages are audited.

## Prerequisites

- [Blood `v0.0.23`](https://github.com/anomalyco/blood/releases/tag/v0.0.23) (`blood` + `std-store`)
- Clang 16+ and `lld` (`wasm-ld`) for native and WebAssembly builds
- Node.js 22+ (for verifying the Phase 0 WASM Fetch ABI shim)

## Quick Start

```sh
blood check
blood test
```

See [`docs/plan.md`](docs/plan.md) for the full architectural and phased roadmap.
