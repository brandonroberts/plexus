# Migrating from Nitro v3 (TypeScript) to Nitrox (Blood)

This guide maps Nitro `v3.0.26122300` (TypeScript/Node) patterns to their idiomatic **Nitrox** (Blood `v0.0.23`) equivalents.

## 1. Configuration (`nitro.config.ts` -> `nitrox.toml`)

| Nitro v3 (`nitro.config.ts`) | Nitrox (`nitrox.toml`) |
|---|---|
| `export default defineNitroConfig({ compatibilityDate: "2026-12-23" })` | `compatibility_date = "2026-12-23"` |
| `baseURL: "/v1"` | `base_url = "/v1"` |
| `preset: "cloudflare-workers"` | `preset = "cloudflare"` |
| `routeRules: { "/api/**": { cors: true, headers: { "x-v": "3" } } }` | `[route_rules."/api/**"]` + `[route_rules."/api/**".headers]` |
| `runtimeConfig: { apiToken: "" }` (`NITRO_API_TOKEN`) | `[runtime_config.secrets]` (`NITRO_API_TOKEN` or `NITROX_API_TOKEN`, wrapped in `std.Redacted<str>`) |
| `storage: { cache: { driver: "fs" } }` | `[kv.cache]` (`driver = "fs"`) |
| `database: { default: { connector: "sqlite" } }` | `[database.default]` (`connector = "sqlite"`) |

## 2. Filesystem Routing Conventions

Route file conventions match Nitro v3 directly, replacing `.ts` with `.blood`:

| File | Route |
|---|---|
| `routes/index.blood` | `GET/ANY /` |
| `routes/users/[id].get.blood` | `GET /users/:id` |
| `routes/docs/[...slug].blood` | `ANY /docs/:slug(.*)` (also matches `/docs`) |
| `routes/items/[[cat]].blood` | `ANY /items/:cat?` |
| `api/health.post.blood` | `POST /api/health` |
| `api/chat.ws.blood` | WebSocket `/api/chat` |
| `routes/debug.dev.blood` | Included only when `dev = true` |
| `tasks/db/migrate.blood` | Task `db:migrate` |

## 3. Architectural Differences (JS/TS -> Blood)

- **Typed Effects instead of `unctx` / globals:** Functions declare capabilities explicitly (`needs { std.sys.Fs, std.sys.Clock }`), enabling deterministic tests with `provide { std.sys.MemFs, std.sys.Env.Empty, std.sim.SimDisk, std.sys.SimFs }` without mocks or containers.
- **No `dyn` or storable closures:** Middleware chains, route dispatchers, plugins, and tasks are emitted AOT by `nitrox_codegen` (`gen_*.blood`) and compiled statically.
- **HashDoS Safety:** Every request-keyed collection uses `std.SecureMap` instead of unseeded `Map`.
- **Linear Resource Cleanup:** Sockets (`std.os.Fd`) and child processes (`std.sys.PipeChild`) are linear types — forgetting to close them is a compile-time error.
- **Zero-FFI Production TLS Boundary:** Until Blood's cryptography and TLS packages complete an independent security audit, deploy native Nitrox behind a TLS-terminating reverse proxy (ready-to-use `Caddyfile` and `nginx.conf` templates are emitted in `.output/tls-proxy/`).

## 4. Pairing with Vite / Frontend Frameworks

Configure your frontend SSR server under `[services.ssr]` in `nitrox.toml`:

```toml
[services.ssr]
upstream_url = "http://127.0.0.1:5173"
```

Nitrox's `nitrox_presets.render_via_ssr_service` forwards SSR fragments and injects them into `<!--ssr-outlet-->` in `app.html` while serving API routes and static assets natively.
