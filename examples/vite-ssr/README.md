# Plexus + Vite SSR Example

Demonstrates pairing a **Vite** frontend (client hydration + SSR entry) with a **Plexus** Blood backend via Plexus's **External SSR Service Bridge** (`[services.ssr]` + `<!--ssr-outlet-->`), including building and running the **real compiled standalone production server binary**.

## How It Works

1. **API & Static Assets compile natively into Blood (`plexus-server`):** `api/health.get.blood`, `api/items.get.blood`, `/_openapi.json`, route rules (CORS/headers), and `.output/public/*` are compiled into a single standalone ~407 KiB ELF binary (`.output/server/plexus-server`) with zero Node.js runtime overhead on API and static paths.
2. **HTML Page Rendering bridges to Vite SSR:** Non-API page requests forward to `[services.ssr]` (`PLEXUS_SSR_URL` / `upstream_url`), injecting the SSR fragment into `.output/public/index.html` (if built by Vite) or `index.html`'s `<!--ssr-outlet-->`.
3. **In Development (`vite.config.ts`):** Vite proxies `/api/**` and `/_openapi.json` to `plexus dev` (`http://127.0.0.1:3000`) while serving HMR assets and SSR fragments.

## Development

```sh
# 1. Start the Plexus API backend
plexus dev examples/vite-ssr --port 3000

# 2. Start Vite frontend (in another terminal)
cd examples/vite-ssr && npm install && npm run dev
```

## Production Built Server

```sh
# 1. (Optional) Build Vite client assets & SSR bundle into .output/public + dist/ssr
cd examples/vite-ssr && npm run build

# 2. Compile the standalone Blood production server binary
plexus build examples/vite-ssr
# -> emits examples/vite-ssr/.output/server/plexus-server (~407 KiB release binary)

# 3. Run the compiled production server directly (no Blood toolchain needed at runtime!)
HOST=0.0.0.0 PORT=3000 PLEXUS_SSR_URL=http://127.0.0.1:5173 \
  ./examples/vite-ssr/.output/server/plexus-server

# 4. Run the automated live TCP verification against the compiled server:
node examples/vite-ssr/verify.mjs
```
