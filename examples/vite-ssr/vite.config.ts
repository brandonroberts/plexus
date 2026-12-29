import { defineConfig } from "vite";

const PLEXUS_API_ORIGIN = process.env.PLEXUS_ORIGIN ?? "http://127.0.0.1:3000";

/**
 * Minimal Vite plugin bridging SSR fragment rendering with a Plexus Blood server:
 * - Proxies `/api/**` and `/_openapi.json` to Plexus during `vite dev`
 * - Exposes `/__ssr` so Plexus's `[services.ssr]` bridge can fetch rendered HTML fragments
 */
function plexusSsrPlugin() {
  return {
    name: "plexus-ssr-bridge",
    configureServer(server) {
      server.middlewares.use("/__ssr", async (req, res, next) => {
        try {
          const mod = await server.ssrLoadModule("/src/entry-server.ts");
          const url = new URL(req.url ?? "/", "http://127.0.0.1");
          const html = await mod.render(url.searchParams.get("path") ?? "/");
          res.statusCode = 200;
          res.setHeader("content-type", "text/html; charset=utf-8");
          res.end(html);
        } catch (err) {
          next(err);
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [plexusSsrPlugin()],
  server: {
    host: "127.0.0.1",
    port: 5173,
    proxy: {
      "/api": { target: PLEXUS_API_ORIGIN, changeOrigin: true },
      "/_openapi.json": { target: PLEXUS_API_ORIGIN, changeOrigin: true },
    },
  },
});
