import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import { parseConfig } from "../src/config.js";
import { ShareStore } from "../src/store/db.js";
import { API_KEY, startMockImmich } from "./mockImmich.js";

// bob has an Immich key of his own that sees only album-2; alice and everyone else use the shared key.
const BOB_KEY = "bob-key";
const asUser = (name: string) => ({ "remote-user": name, "remote-groups": "admins" });

let immich: Awaited<ReturnType<typeof startMockImmich>>;
let app: FastifyInstance;
let store: ShareStore;

beforeAll(async () => {
  immich = await startMockImmich();
  immich.state.keys[BOB_KEY] = ["album-2"];
});
afterAll(async () => {
  await immich.app.close();
});
beforeEach(async () => {
  await app?.close();
  store = new ShareStore(":memory:");
  const config = parseConfig({
    immich: { url: immich.url, apiKey: API_KEY },
    server: { trustedProxies: ["loopback"], publicBaseUrl: "https://timeline.example.com" },
    admin: { allowedGroups: ["admins"], users: [{ name: "bob", immichApiKey: BOB_KEY }] },
  });
  app = await buildApp({ config, store, sessionSecret: "x".repeat(32), logger: false });
  immich.requests.length = 0;
});

const create = (user: string, albumId: string) =>
  app.inject({ method: "POST", url: "/api/admin/shares", headers: asUser(user), payload: { albumId } });
const albumsOf = async (user: string) =>
  (await app.inject({ url: "/api/admin/immich/albums", headers: asUser(user) })).json().map((a: { id: string }) => a.id);
const keysUsedFor = (path: string) =>
  immich.requests.filter((r) => r.url.startsWith(path)).map((r) => r.headers["x-api-key"]);

describe("admin users with an own Immich key", () => {
  it("shows each user only the albums their key can see", async () => {
    expect(await albumsOf("bob")).toEqual(["album-2"]);
    expect((await albumsOf("alice")).sort()).toEqual(["album-1", "album-2"]);
    expect((await albumsOf("carol")).sort()).toEqual(["album-1", "album-2"]); // no entry: shared key, as before
  });

  it("tells the admin page whether this user works with an own key", async () => {
    const me = async (user: string) => (await app.inject({ url: "/api/admin/me", headers: asUser(user) })).json();
    expect(await me("bob")).toMatchObject({ multiUser: true, ownKey: true });
    expect(await me("alice")).toMatchObject({ multiUser: true, ownKey: false });
  });

  it("refuses to create a link for an album the user's key cannot see", async () => {
    expect((await create("bob", "album-1")).statusCode).toBeGreaterThanOrEqual(400);
    expect(store.list()).toHaveLength(0);
  });

  it("keeps each owner's links apart", async () => {
    const mine = (await create("bob", "album-2")).json();
    const shared = (await create("alice", "album-1")).json();
    expect(store.get(mine.id)).toMatchObject({ owner: "bob", createdBy: "bob" });
    expect(store.get(shared.id)).toMatchObject({ owner: null, createdBy: "alice" });

    const listed = async (user: string) =>
      (await app.inject({ url: "/api/admin/shares", headers: asUser(user) })).json().map((s: { id: number }) => s.id);
    expect(await listed("bob")).toEqual([mine.id]);
    expect(await listed("alice")).toEqual([shared.id]);
    expect(await listed("carol")).toEqual([shared.id]); // the shared pool is common to everyone without an own key

    const withLinks = (await app.inject({ url: "/api/admin/immich/albums", headers: asUser("bob") })).json();
    expect(withLinks.map((a: { shares: unknown[] }) => a.shares.length)).toEqual([1]);
  });

  it("answers another owner's link like an unknown one", async () => {
    const mine = (await create("bob", "album-2")).json();
    const patch = await app.inject({ method: "PATCH", url: `/api/admin/shares/${mine.id}`, headers: asUser("alice"), payload: { enabled: false } });
    expect(patch.statusCode).toBe(404);
    const del = await app.inject({ method: "DELETE", url: `/api/admin/shares/${mine.id}`, headers: asUser("alice") });
    expect(del.statusCode).toBe(404);
    expect(store.get(mine.id)).toMatchObject({ enabled: true });

    const ok = await app.inject({ method: "PATCH", url: `/api/admin/shares/${mine.id}`, headers: asUser("bob"), payload: { enabled: false } });
    expect(ok.statusCode).toBe(200);
    expect((await app.inject({ method: "DELETE", url: `/api/admin/shares/${mine.id}`, headers: asUser("bob") })).statusCode).toBe(204);
  });

  it("serves the public timeline, media and status with the key of the link's owner", async () => {
    const mine = (await create("bob", "album-2")).json();
    const token = mine.url.split("/t/")[1];
    immich.requests.length = 0;

    expect((await app.inject({ url: `/api/public/timeline/${token}` })).statusCode).toBe(200);
    expect((await app.inject({ url: `/api/public/timeline/${token}/status` })).json()).toMatchObject({ state: "ok", cover: "b1" });
    expect((await app.inject({ url: `/api/public/timeline/${token}/assets/b1/thumbnail` })).statusCode).toBe(200);
    expect(new Set(immich.requests.map((r) => r.headers["x-api-key"]))).toEqual(new Set([BOB_KEY]));
  });

  it("does not let a link read an album its owner's key cannot see", async () => {
    // A link of bob for album-1 (not visible to his key), e.g. left over after a change in Immich.
    const share = store.create("album-1", "bob", "bob");
    const res = await app.inject({ url: `/api/public/timeline/${share.token}` });
    expect(res.statusCode).toBe(404);
    expect(keysUsedFor("/api/albums")).not.toContain(API_KEY);
  });

  it("lets a link of the shared pool keep using the shared key", async () => {
    const shared = (await create("alice", "album-1")).json();
    immich.requests.length = 0;
    expect((await app.inject({ url: `/api/public/timeline/${shared.url.split("/t/")[1]}` })).statusCode).toBe(200);
    expect(new Set(immich.requests.map((r) => r.headers["x-api-key"]))).toEqual(new Set([API_KEY]));
  });

  it("clears only the caches of the signed-in user's own access", async () => {
    const mine = (await create("bob", "album-2")).json();
    const token = mine.url.split("/t/")[1];
    await app.inject({ url: `/api/public/timeline/${token}` });
    immich.requests.length = 0;
    await app.inject({ url: `/api/public/timeline/${token}` });
    expect(immich.requests).toHaveLength(0); // cached

    await app.inject({ method: "POST", url: "/api/admin/cache/clear", headers: asUser("alice") });
    await app.inject({ url: `/api/public/timeline/${token}` });
    expect(immich.requests).toHaveLength(0); // alice cleared the shared cache, not bob's

    await app.inject({ method: "POST", url: "/api/admin/cache/clear", headers: asUser("bob") });
    await app.inject({ url: `/api/public/timeline/${token}` });
    expect(immich.requests.length).toBeGreaterThan(0);
  });
});

describe("without admin.users", () => {
  it("behaves as before: everyone shares one pool", async () => {
    await app.close();
    store = new ShareStore(":memory:");
    const config = parseConfig({
      immich: { url: immich.url, apiKey: API_KEY },
      server: { trustedProxies: ["loopback"] },
      admin: { allowedGroups: ["admins"] },
    });
    app = await buildApp({ config, store, sessionSecret: "x".repeat(32), logger: false });
    await create("alice", "album-1");
    const listed = (await app.inject({ url: "/api/admin/shares", headers: asUser("dave") })).json();
    expect(listed).toHaveLength(1);
    expect((await app.inject({ url: "/api/admin/me", headers: asUser("dave") })).json()).toMatchObject({ multiUser: false, ownKey: false });
  });
});
