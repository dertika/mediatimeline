import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import { ACCENTS } from "../accent.js";
import { createAdminGuard } from "../auth/adminGuard.js";
import { hashPassword } from "../auth/unlock.js";
import { CAPTION_SOURCES } from "../caption.js";
import type { Share } from "../store/db.js";
import type { AppDeps } from "../app.js";
import { readSession } from "../auth/oidc.js";
import { publicBaseUrl } from "../url.js";
import { forwardableHeaders, pipeUpstream } from "./proxy.js";
import { isExpired } from "./public.js";

const CreateShareBody = z.object({ albumId: z.string().min(1) });

const PlaceBody = z.object({
  name: z.string().trim().min(1).max(200),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

const UpdateShareBody = z.object({
  enabled: z.boolean().optional(),
  titleOverride: z
    .string()
    .trim()
    .max(200)
    .nullable()
    .optional()
    .transform((v) => (v === "" ? null : v)),
  expiresAt: z.iso.datetime({ offset: true }).nullable().optional(),
  routeFrom: z.iso.datetime({ offset: true }).nullable().optional(),
  routeTo: z.iso.datetime({ offset: true }).nullable().optional(),
  password: z.string().min(1).max(200).nullable().optional(),
  captionSource: z.enum(CAPTION_SOURCES).optional(),
  showComments: z.boolean().optional(),
  tourIntervalSeconds: z.number().int().min(2).max(60).optional(),
  tourRadiusMeters: z.number().int().min(10).max(50_000).optional(),
  tourVideoMaxSeconds: z.number().int().min(0).max(600).optional(),
  tripStart: PlaceBody.nullable().optional(),
  tripEnd: PlaceBody.nullable().optional(),
  tripEndSameAsStart: z.boolean().optional(),
  showRoute: z.boolean().optional(),
  accent: z.enum(ACCENTS).optional(),
  photoClickTour: z.boolean().optional(),
  highlightMinLikes: z.number().int().min(0).max(1000).optional(),
  tourPlaceCards: z.boolean().optional(),
});

const GeocodeQuery = z.object({ q: z.string().trim().min(2).max(100) });

const IdParams = z.object({ id: z.coerce.number().int().positive() });

export async function adminRoutes(app: FastifyInstance, deps: AppDeps) {
  const { store, tenants, config, geocoder } = deps;

  /** The Immich access and link owner of the signed-in admin user. */
  const accessOf = (req: FastifyRequest) => {
    const owner = tenants.ownerOf(req.adminUser);
    return { owner, ...tenants.forOwner(owner) };
  };

  /** A link of the signed-in user's view; others (and unknown ids) are not found. */
  const ownShare = (id: number, req: FastifyRequest) => {
    const share = store.get(id);
    return share && tenants.belongs(share, accessOf(req).owner) ? share : undefined;
  };

  const { userHeader, groupsHeader, allowedGroups, proxySecret, proxySecretHeader, oidc } = config.admin;
  app.addHook(
    "onRequest",
    createAdminGuard({
      trustedProxies: config.server.trustedProxies,
      userHeader,
      groupsHeader,
      allowedGroups,
      proxySecret,
      proxySecretHeader,
      oidc: oidc && {
        readSession,
        origin: new URL(config.server.publicBaseUrl!).origin,
        loginPath: "/api/auth/login",
      },
    }),
  );

  // Without the fallback, an admin user who is not listed in admin.users has no Immich access.
  // /me stays open, so that the page can say so.
  app.addHook("onRequest", async (req, reply) => {
    if (req.routeOptions.url === "/api/admin/me" || tenants.hasAccess(req.adminUser)) return;
    return reply.code(403).send({ error: "no_immich_access" });
  });

  const baseUrl = (req: FastifyRequest) => publicBaseUrl(config, req);

  /** GeoPulse may be used for a link if both the signed-in user and the link's creator are allowed. */
  const geopulseAllowed = (share: Share, req: FastifyRequest) =>
    Boolean(deps.geopulse?.can(req.adminUser?.name) && deps.geopulse.can(share.createdBy));

  const toDto = (share: Share, req: FastifyRequest) => ({
    id: share.id,
    albumId: share.albumId,
    url: `${baseUrl(req)}/t/${share.token}`,
    titleOverride: share.titleOverride,
    enabled: share.enabled,
    expiresAt: share.expiresAt,
    expired: isExpired(share),
    hasPassword: share.passwordHash !== null,
    captionSource: share.captionSource,
    showComments: share.showComments,
    tourIntervalSeconds: share.tourIntervalSeconds,
    tourRadiusMeters: share.tourRadiusMeters,
    tourVideoMaxSeconds: share.tourVideoMaxSeconds,
    tripStart: share.tripStart,
    tripEnd: share.tripEnd,
    tripEndSameAsStart: share.tripEndSameAsStart,
    showRoute: share.showRoute,
    geopulseAllowed: geopulseAllowed(share, req),
    accent: share.accent,
    photoClickTour: share.photoClickTour,
    highlightMinLikes: share.highlightMinLikes,
    tourPlaceCards: share.tourPlaceCards,
    routeFrom: share.routeFrom,
    routeTo: share.routeTo,
    createdAt: share.createdAt,
    createdBy: share.createdBy,
  });

  // Also tells the admin page which optional integrations are set up.
  app.get("/api/admin/me", async (req) => ({
    ...req.adminUser,
    geopulse: Boolean(deps.geopulse?.can(req.adminUser?.name)),
    // With admin.users: whether this user works with an own Immich key (else with the shared one).
    multiUser: tenants.multiUser,
    ownKey: tenants.ownerOf(req.adminUser) !== null,
    noAccess: !tenants.hasAccess(req.adminUser),
  }));

  app.get("/api/admin/immich/albums", async (req) => {
    const { owner, client } = accessOf(req);
    const albums = await client.listAlbums();
    const shares = store.list().filter((s) => tenants.belongs(s, owner));
    return albums
      .map((a) => ({
        id: a.id,
        albumName: a.albumName,
        description: a.description ?? null,
        assetCount: a.assetCount,
        thumbnailAssetId: a.albumThumbnailAssetId ?? null,
        startDate: a.startDate ?? null,
        endDate: a.endDate ?? null,
        shares: shares.filter((s) => s.albumId === a.id).map((s) => toDto(s, req)),
      }))
      .sort((a, b) => (b.startDate ?? "").localeCompare(a.startDate ?? ""));
  });

  app.get<{ Params: { assetId: string } }>(
    "/api/admin/immich/assets/:assetId/thumbnail",
    async (req, reply) => {
      const upstream = await accessOf(req).client.thumbnail(req.params.assetId, "thumbnail", forwardableHeaders(req));
      return pipeUpstream(reply, upstream, "private, max-age=3600");
    },
  );

  // Place search for the start and end of a trip.
  app.get("/api/admin/geocode", async (req, reply) => {
    const query = GeocodeQuery.safeParse(req.query);
    if (!query.success) return reply.code(400).send({ error: "invalid_query" });
    try {
      return await geocoder.search(query.data.q);
    } catch (err) {
      req.log.warn({ err }, "geocoder request failed");
      return reply.code(502).send({ error: "geocoder_unavailable" });
    }
  });

  app.get("/api/admin/shares", async (req) => store.list().filter((s) => tenants.belongs(s, accessOf(req).owner)).map((s) => toDto(s, req)));

  app.post("/api/admin/shares", async (req, reply) => {
    const body = CreateShareBody.safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: "invalid_body" });
    // Verifies the album exists and that the API key can read it.
    const { owner, client } = accessOf(req);
    await client.getAlbum(body.data.albumId);
    const share = store.create(body.data.albumId, req.adminUser?.name ?? null, owner);
    return reply.code(201).send(toDto(share, req));
  });

  app.patch("/api/admin/shares/:id", async (req, reply) => {
    const params = IdParams.safeParse(req.params);
    const body = UpdateShareBody.safeParse(req.body);
    if (!params.success || !body.success) return reply.code(400).send({ error: "invalid_body" });
    // Other owners' links look like unknown ones.
    const existing = ownShare(params.data.id, req);
    if (!existing) return reply.code(404).send({ error: "not_found" });
    // Switching the route on or setting its range needs permission; switching off and clearing is always fine.
    const usesGeoPulse = body.data.showRoute === true || Boolean(body.data.routeFrom) || Boolean(body.data.routeTo);
    if (usesGeoPulse && !geopulseAllowed(existing, req)) return reply.code(403).send({ error: "geopulse_not_allowed" });
    const { password, ...rest } = body.data;
    const updated = store.update(params.data.id, {
      ...rest,
      expiresAt: rest.expiresAt === undefined ? undefined : rest.expiresAt && new Date(rest.expiresAt).toISOString(),
      routeFrom: rest.routeFrom === undefined ? undefined : rest.routeFrom && new Date(rest.routeFrom).toISOString(),
      routeTo: rest.routeTo === undefined ? undefined : rest.routeTo && new Date(rest.routeTo).toISOString(),
      passwordHash: password === undefined ? undefined : password && (await hashPassword(password)),
    });
    if (!updated) return reply.code(404).send({ error: "not_found" });
    return toDto(updated, req);
  });

  app.delete("/api/admin/shares/:id", async (req, reply) => {
    const params = IdParams.safeParse(req.params);
    if (!params.success) return reply.code(400).send({ error: "invalid_body" });
    if (!ownShare(params.data.id, req)) return reply.code(404).send({ error: "not_found" });
    if (!store.delete(params.data.id)) return reply.code(404).send({ error: "not_found" });
    return reply.code(204).send();
  });

  app.post("/api/admin/cache/clear", async (req) => {
    accessOf(req).cache.invalidate();
    return { ok: true };
  });
}
