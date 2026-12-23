import Fastify from "fastify";
import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import { parseConfig } from "../src/config.js";
import { ShareStore } from "../src/store/db.js";
import { API_KEY, startMockImmich } from "./mockImmich.js";

// Each GeoPulse token belongs to one person: this stand-in answers with a different place per token.
const START_LAT: Record<string, number> = { "gp-shared": 60, "gp-alice": 50 };

async function startMockGeoPulse() {
  const app = Fastify();
  const keys: unknown[] = [];
  app.addHook("onRequest", async (req, reply) => {
    keys.push(req.headers["x-api-key"]);
    if (!(String(req.headers["x-api-key"]) in START_LAT)) return reply.code(401).send({});
  });
  const lat = (req: { headers: Record<string, unknown> }) => START_LAT[String(req.headers["x-api-key"])]!;
  app.get("/api/gps/path", async (req) => {
    const points = [0, 1, 2, 3].map((k) => ({
      latitude: lat(req) + k * 0.1,
      longitude: 5 + k * 0.1,
      timestamp: new Date(Date.parse("2026-06-01T09:00:00Z") + k * 3600_000).toISOString(),
    }));
    return { status: "success", data: { points, segments: [points] } };
  });
  app.get("/api/streaming-timeline", async () => ({
    status: "success",
    data: { stays: [], trips: [{ timestamp: "2026-06-01T08:00:00Z", tripDuration: 4 * 86_400, movementType: "CAR" }] },
  }));
  await app.listen({ port: 0, host: "127.0.0.1" });
  const address = app.server.address();
  return { app, keys, url: `http://127.0.0.1:${typeof address === "object" && address ? address.port : 0}` };
}

const asUser = (name: string) => ({ "remote-user": name, "remote-groups": "admins" });

let immich: Awaited<ReturnType<typeof startMockImmich>>;
let geopulse: Awaited<ReturnType<typeof startMockGeoPulse>>;
let app: FastifyInstance;
let store: ShareStore;

beforeAll(async () => {
  immich = await startMockImmich();
  geopulse = await startMockGeoPulse();
});
afterAll(async () => {
  await app?.close();
  await immich.app.close();
  await geopulse.app.close();
});

async function start(geopulseConfig: object, users: object[] = []) {
  await app?.close();
  store = new ShareStore(":memory:");
  const config = parseConfig({
    immich: { url: immich.url, apiKey: API_KEY },
    server: { trustedProxies: ["loopback"], publicBaseUrl: "https://timeline.example.com" },
    admin: { allowedGroups: ["admins"], users },
    geopulse: { url: geopulse.url, ...geopulseConfig },
  });
  app = await buildApp({ config, store, sessionSecret: "x".repeat(32), logger: false });
  geopulse.keys.length = 0;
}
beforeEach(() => {
  geopulse.keys.length = 0;
});

const createWithRoute = async (user: string) => {
  const created = (await app.inject({ method: "POST", url: "/api/admin/shares", headers: asUser(user), payload: { albumId: "album-1" } })).json();
  store.update(created.id, { showRoute: true });
  return created as { id: number; url: string };
};
const routeOf = async (url: string) => (await app.inject({ url: `/api/public/timeline/${url.split("/t/")[1]}` })).json().route as { points: number[][] }[] | null;

describe("GeoPulse tokens per user", () => {
  it("loads the route with the token of the link's creator: an own token, else the shared one", async () => {
    await start({ apiKey: "gp-shared" }, [{ name: "alice", useSharedKey: true, geopulseApiKey: "gp-alice" }]);
    const alices = await createWithRoute("alice");
    const christians = await createWithRoute("christian");

    expect((await routeOf(alices.url))![0]!.points[0]![0]).toBeCloseTo(50, 0);
    expect((await routeOf(christians.url))![0]!.points[0]![0]).toBeCloseTo(60, 0);
    expect(geopulse.keys.filter((k) => k === "gp-alice").length).toBeGreaterThan(0);
    expect(new Set(geopulse.keys)).toEqual(new Set(["gp-alice", "gp-shared"]));
  });

  it("works with own tokens only, without a shared one", async () => {
    await start({}, [{ name: "alice", useSharedKey: true, geopulseApiKey: "gp-alice" }]);
    const me = async (user: string) => (await app.inject({ url: "/api/admin/me", headers: asUser(user) })).json();
    expect((await me("alice")).geopulse).toBe(true);
    expect((await me("bob")).geopulse).toBe(false);

    const bobs = await createWithRoute("bob");
    geopulse.keys.length = 0;
    expect(await routeOf(bobs.url)).toBeNull();
    expect(geopulse.keys).toEqual([]);
  });

  it("limits only the shared token with allowedUsers: a user with an own token is always allowed", async () => {
    await start({ apiKey: "gp-shared", allowedUsers: ["christian"] }, [
      { name: "alice", useSharedKey: true, geopulseApiKey: "gp-alice" },
    ]);
    const me = async (user: string) => (await app.inject({ url: "/api/admin/me", headers: asUser(user) })).json();
    expect((await me("christian")).geopulse).toBe(true);
    expect((await me("alice")).geopulse).toBe(true);
    expect((await me("bob")).geopulse).toBe(false);

    const alices = await createWithRoute("alice");
    const bobs = await createWithRoute("bob");
    expect(await routeOf(alices.url)).not.toBeNull();
    geopulse.keys.length = 0;
    expect(await routeOf(bobs.url)).toBeNull();
    expect(geopulse.keys).toEqual([]);

    const on = await app.inject({ method: "PATCH", url: `/api/admin/shares/${bobs.id}`, headers: asUser("bob"), payload: { showRoute: true } });
    expect(on.statusCode).toBe(403);
    const dto = (await app.inject({ url: "/api/admin/shares", headers: asUser("alice") })).json().find((s: { id: number }) => s.id === alices.id);
    expect(dto.geopulseAllowed).toBe(true);
  });

  it("uses the token of the link's creator, never that of the user who switches the route on", async () => {
    await start({ apiKey: "gp-shared" }, [{ name: "alice", useSharedKey: true, geopulseApiKey: "gp-alice" }]);
    const created = (await app.inject({ method: "POST", url: "/api/admin/shares", headers: asUser("christian"), payload: { albumId: "album-1" } })).json();
    // alice, who has an own token, switches the route on for a link of christian
    const on = await app.inject({ method: "PATCH", url: `/api/admin/shares/${created.id}`, headers: asUser("alice"), payload: { showRoute: true } });
    expect(on.statusCode).toBe(200);
    expect((await routeOf(created.url))![0]!.points[0]![0]).toBeCloseTo(60, 0); // christian's place, not alice's 50
    expect(geopulse.keys).not.toContain("gp-alice");
  });
});
