import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import { parseConfig } from "../src/config.js";
import { ShareStore } from "../src/store/db.js";
import { API_KEY, startMockImmich } from "./mockImmich.js";

// bob has an Immich key of his own that sees only album-2; alice and everyone else use the shared key.
const BOB_KEY = "bob-key";
const asUser = (name: string) => ({ "remote-user": name, "remote-groups": "admins" });

const INDEX = `<!doctype html><html><head><title>mediatimeline</title></head><body>app</body></html>`;
const staticDir = mkdtempSync(join(tmpdir(), "mt-static-"));
writeFileSync(join(staticDir, "index.html"), INDEX);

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
    server: { trustedProxies: ["loopback"], publicBaseUrl: "https://timeline.example.com", staticDir },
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

  it("treats a link of a user without an own key (any more) as part of the shared pool", async () => {
    const orphan = store.create("album-1", "dave", "dave"); // dave was removed from admin.users
    expect((await app.inject({ url: "/api/admin/shares", headers: asUser("bob") })).json()).toEqual([]);
    const listed = (await app.inject({ url: "/api/admin/shares", headers: asUser("alice") })).json();
    expect(listed.map((s: { id: number }) => s.id)).toEqual([orphan.id]);
    // still served by the shared key publicly, and somebody can revoke it
    expect((await app.inject({ url: `/api/public/timeline/${orphan.token}` })).statusCode).toBe(200);
    const off = await app.inject({ method: "PATCH", url: `/api/admin/shares/${orphan.id}`, headers: asUser("alice"), payload: { enabled: false } });
    expect(off.statusCode).toBe(200);
    expect((await app.inject({ method: "DELETE", url: `/api/admin/shares/${orphan.id}`, headers: asUser("bob") })).statusCode).toBe(404);
  });

  it("fetches the admin thumbnails with the key of the signed-in user", async () => {
    immich.requests.length = 0;
    expect((await app.inject({ url: "/api/admin/immich/assets/b1/thumbnail", headers: asUser("bob") })).statusCode).toBe(200);
    expect((await app.inject({ url: "/api/admin/immich/assets/b1/thumbnail", headers: asUser("alice") })).statusCode).toBe(200);
    expect(keysUsedFor("/api/assets/b1/thumbnail")).toEqual([BOB_KEY, API_KEY]);
  });

  it("keeps a password link of an own-key user locked and serves it with that key once unlocked", async () => {
    const mine = (await create("bob", "album-2")).json();
    const token = mine.url.split("/t/")[1];
    const set = await app.inject({ method: "PATCH", url: `/api/admin/shares/${mine.id}`, headers: asUser("bob"), payload: { password: "geheim" } });
    expect(set.statusCode).toBe(200);
    immich.requests.length = 0;

    const locked = await app.inject({ url: `/api/public/timeline/${token}/status` });
    expect(locked.json()).toEqual({ state: "password", title: "Privat" });
    expect((await app.inject({ url: `/api/public/timeline/${token}/assets/b1/thumbnail` })).statusCode).toBe(401);

    const unlock = await app.inject({ method: "POST", url: `/api/public/timeline/${token}/unlock`, payload: { password: "geheim" } });
    const cookies = { mt_unlock: unlock.cookies.find((c) => c.name === "mt_unlock")!.value };
    expect((await app.inject({ url: `/api/public/timeline/${token}/status`, cookies })).json()).toMatchObject({ state: "ok", cover: "b1" });
    expect((await app.inject({ url: `/api/public/timeline/${token}/assets/b1/thumbnail`, cookies })).statusCode).toBe(200);
    expect(new Set(immich.requests.map((r) => r.headers["x-api-key"]))).toEqual(new Set([BOB_KEY]));
  });

  it("builds the link preview with the key of the link's owner", async () => {
    const mine = (await create("bob", "album-2")).json();
    immich.requests.length = 0;
    const res = await app.inject({ url: `/t/${mine.url.split("/t/")[1]}` });
    expect(res.statusCode).toBe(200);
    expect(res.body).toContain("Privat");
    expect(new Set(immich.requests.map((r) => r.headers["x-api-key"]))).toEqual(new Set([BOB_KEY]));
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

describe("with fallbackToGlobalKey off", () => {

  async function startWithoutFallback(users: object[]) {
    await app.close();
    store = new ShareStore(":memory:");
    const config = parseConfig({
      immich: { url: immich.url, apiKey: API_KEY },
      server: { trustedProxies: ["loopback"], publicBaseUrl: "https://timeline.example.com" },
      admin: { allowedGroups: ["admins"], fallbackToGlobalKey: false, users },
    });
    app = await buildApp({ config, store, sessionSecret: "x".repeat(32), logger: false });
  }
  beforeEach(async () => {
    await startWithoutFallback([
      { name: "bob", immichApiKey: BOB_KEY },
      { name: "alice", useSharedKey: true },
    ]);
  });

  const call = (user: string, method: "GET" | "POST" | "PATCH" | "DELETE", url: string, payload?: object) =>
    app.inject({ method, url, headers: asUser(user), payload });

  it("gives an unlisted user no Immich access on any admin route but /me", async () => {
    const shared = store.create("album-1", "alice");
    const routes: [("GET" | "POST" | "PATCH" | "DELETE"), string, object?][] = [
      ["GET", "/api/admin/immich/albums"],
      ["GET", "/api/admin/immich/assets/a1/thumbnail"],
      ["GET", "/api/admin/shares"],
      ["POST", "/api/admin/shares", { albumId: "album-1" }],
      ["PATCH", `/api/admin/shares/${shared.id}`, { enabled: false }],
      ["DELETE", `/api/admin/shares/${shared.id}`],
      ["POST", "/api/admin/cache/clear"],
      ["GET", "/api/admin/geocode?q=rom"],
    ];
    for (const [method, url, payload] of routes) {
      const res = await call("carol", method, url, payload);
      expect([method, url, res.statusCode, res.json()]).toEqual([method, url, 403, { error: "no_immich_access" }]);
    }
    expect(store.get(shared.id)).toMatchObject({ enabled: true });
    expect(store.list()).toHaveLength(1);
  });

  it("tells the admin page when there is no access", async () => {
    const me = async (user: string) => (await call(user, "GET", "/api/admin/me")).json();
    expect(await me("carol")).toMatchObject({ multiUser: true, noAccess: true, ownKey: false });
    expect(await me("alice")).toMatchObject({ noAccess: false, ownKey: false });
    expect(await me("bob")).toMatchObject({ noAccess: false, ownKey: true });
  });

  it("lets a user with useSharedKey manage the shared pool and bob his own", async () => {
    const old = store.create("album-1", "carol"); // a link from before there were users
    expect((await albumsOf("alice")).sort()).toEqual(["album-1", "album-2"]);
    const listed = (await call("alice", "GET", "/api/admin/shares")).json();
    expect(listed.map((s: { id: number }) => s.id)).toEqual([old.id]);
    expect((await call("alice", "PATCH", `/api/admin/shares/${old.id}`, { enabled: false })).statusCode).toBe(200);
    expect(await albumsOf("bob")).toEqual(["album-2"]);
    expect((await call("bob", "GET", "/api/admin/shares")).json()).toEqual([]);
  });

  it("keeps serving links of the shared pool publicly with the shared key", async () => {
    const old = store.create("album-1", "carol");
    immich.requests.length = 0;
    expect((await app.inject({ url: `/api/public/timeline/${old.token}` })).statusCode).toBe(200);
    expect(new Set(immich.requests.map((r) => r.headers["x-api-key"]))).toEqual(new Set([API_KEY]));
  });

  it("warns at start when nobody can manage the shared pool", async () => {
    const lines: string[] = [];
    await app.close();
    store = new ShareStore(":memory:");
    const config = parseConfig({
      immich: { url: immich.url, apiKey: API_KEY },
      server: { trustedProxies: ["loopback"] },
      admin: { allowedGroups: ["admins"], fallbackToGlobalKey: false, users: [{ name: "bob", immichApiKey: BOB_KEY }] },
    });
    app = await buildApp({
      config,
      store,
      sessionSecret: "x".repeat(32),
      logger: { level: "warn", stream: { write: (l: string) => lines.push(l) } },
    });
    expect(lines.join("\n")).toMatch(/nobody can manage them/);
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
