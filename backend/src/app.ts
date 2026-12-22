import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import compress from "@fastify/compress";
import cookie from "@fastify/cookie";
import rateLimit from "@fastify/rate-limit";
import fastifyStatic from "@fastify/static";
import Fastify, { type FastifyInstance, type FastifyReply, type FastifyServerOptions } from "fastify";
import type { Config } from "./config.js";
import { Geocoder } from "./geocoder.js";
import { GeoPulseAccess, type GeoPulseClient } from "./geopulse.js";
import { AlbumCache } from "./immich/cache.js";
import { Tenants } from "./immich/tenants.js";
import { ImmichClient, ImmichError } from "./immich/client.js";
import { OidcProvider, oidcRoutes } from "./auth/oidc.js";
import { adminRoutes } from "./routes/admin.js";
import { previewRoutes } from "./routes/preview.js";
import { publicRoutes } from "./routes/public.js";
import type { ShareStore } from "./store/db.js";

export interface AppDeps {
  config: Config;
  store: ShareStore;
  immich: ImmichClient;
  cache: AlbumCache;
  /** The Immich access of every owner of links (the shared key and admin users' own keys). */
  tenants: Tenants;
  geocoder: Geocoder;
  /** Only when `geopulse` is configured. */
  geopulse: GeoPulseAccess | null;
}

export interface BuildOptions {
  config: Config;
  store: ShareStore;
  sessionSecret: string;
  immich?: ImmichClient;
  geocoder?: Geocoder;
  geopulse?: GeoPulseClient | null;
  logger?: FastifyServerOptions["logger"];
}

export async function buildApp(opts: BuildOptions): Promise<FastifyInstance> {
  const { config, store } = opts;
  const immich = opts.immich ?? new ImmichClient(config.immich.url, config.immich.apiKey);

  const app = Fastify({
    logger: opts.logger ?? true,
    trustProxy: config.server.trustedProxies,
  });
  if (!config.admin.proxySecret) {
    app.log.warn(
      "admin.proxySecret is not set: Remote-User is trusted by the peer address alone, which behind rootless Podman can be any client (see README, Authelia & nginx)",
    );
  }

  const cache = new AlbumCache(immich, config.cache.albumTtlSeconds * 1000, Date.now, (msg, err) =>
    app.log.warn({ err }, msg),
  );
  const tenants = new Tenants({ client: immich, cache }, config, (client) =>
    new AlbumCache(client, config.cache.albumTtlSeconds * 1000, Date.now, (msg, err) => app.log.warn({ err }, msg)),
  );
  if (!tenants.poolHasManager) {
    app.log.warn(
      "admin.fallbackToGlobalKey is off and no admin.users entry has useSharedKey: true: links created before admin.users stay public, but nobody can manage them",
    );
  }
  const geocoder = opts.geocoder ?? new Geocoder(config.geocoder.url, fetch, config.geocoder.timeoutSeconds * 1000);
  const geopulse =
    opts.geopulse !== undefined
      ? // A given client (tests) stands in for the shared token.
        opts.geopulse && new GeoPulseAccess(opts.geopulse, new Map(), config.geopulse?.allowedUsers)
      : GeoPulseAccess.fromConfig(config, config.cache.albumTtlSeconds * 1000);
  const deps: AppDeps = { config, store, immich, cache, tenants, geocoder, geopulse };

  // JSON and HTML only in practice: images and videos are not compressible types.
  await app.register(compress, { encodings: ["br", "gzip"], threshold: 1024 });
  await app.register(cookie, { secret: opts.sessionSecret });
  await app.register(rateLimit, { global: false });

  app.setErrorHandler((err, req, reply) => {
    if (err instanceof ImmichError) {
      req.log.warn({ err }, "Immich request failed");
      const notFound = err.status === 404 || err.status === 400;
      return reply.code(notFound ? 404 : 502).send({ error: notFound ? "not_found" : "upstream_error" });
    }
    const status = (err as { statusCode?: number }).statusCode;
    if (status && status < 500) return reply.code(status).send({ error: (err as Error).message });
    req.log.error({ err }, "request failed");
    return reply.code(500).send({ error: "internal_error" });
  });

  app.get("/healthz", async () => ({ ok: true }));
  app.get("/readyz", async (_req, reply) => {
    const immichOk = await immich.ping();
    return reply.code(immichOk ? 200 : 503).send({ ok: immichOk, immich: immichOk });
  });

  if (config.admin.oidc) {
    const oidc = new OidcProvider(config.admin.oidc);
    await app.register(async (scope) => oidcRoutes(scope, config, oidc));
  }
  await app.register(async (scope) => publicRoutes(scope, deps));
  await app.register(async (scope) => adminRoutes(scope, deps));

  const staticDir = config.server.staticDir;
  if (staticDir && existsSync(staticDir)) {
    // Real files (JS/CSS chunks, favicon) are served directly; every other GET
    // outside /api falls through to the SPA entry point.
    await app.register(fastifyStatic, { root: staticDir, index: false });
    const indexHtml = readFileSync(join(staticDir, "index.html"), "utf8");
    await app.register(async (scope) => previewRoutes(scope, deps, indexHtml));
    const sendIndex = (reply: FastifyReply) =>
      reply.header("cache-control", "no-cache").sendFile("index.html", { cacheControl: false });
    // The static wildcard would answer "/" (the root directory) with 403.
    app.get("/", (_req, reply) => sendIndex(reply));
    app.setNotFoundHandler((req, reply) => {
      if (req.method !== "GET" || req.url.startsWith("/api/")) {
        return reply.code(404).send({ error: "not_found" });
      }
      return sendIndex(reply);
    });
  }

  return app;
}
