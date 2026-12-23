import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { loadConfig, parseConfig } from "../src/config.js";

describe("config", () => {
  it("applies defaults and normalises the Immich URL", () => {
    const config = parseConfig({ immich: { url: "https://immich.example.com/", apiKey: "k" } });
    expect(config.immich.url).toBe("https://immich.example.com");
    expect(config.server.port).toBe(8080);
    expect(config.admin.userHeader).toBe("Remote-User");
    expect(config.cache.albumTtlSeconds).toBe(300);
  });

  it("has a 15 s geocoder timeout that can be changed within 1 to 60", () => {
    const base = { immich: { url: "https://immich.example.com", apiKey: "k" } };
    expect(parseConfig(base).geocoder.timeoutSeconds).toBe(15);
    expect(parseConfig({ ...base, geocoder: { timeoutSeconds: 30 } }).geocoder.timeoutSeconds).toBe(30);
    expect(() => parseConfig({ ...base, geocoder: { timeoutSeconds: 0 } })).toThrow();
    expect(() => parseConfig({ ...base, geocoder: { timeoutSeconds: 61 } })).toThrow();
  });

  describe("admin users with an own Immich key", () => {
    const base = { immich: { url: "https://immich.example.com", apiKey: "k" } };

    it("has none by default and accepts a list", () => {
      expect(parseConfig(base).admin.users).toEqual([]);
      const config = parseConfig({ ...base, admin: { users: [{ name: "bob", immichApiKey: "bk" }] } });
      expect(config.admin.users).toEqual([{ name: "bob", immichApiKey: "bk" }]);
    });

    it("rejects duplicate names and entries without a key", () => {
      const two = [{ name: "bob", immichApiKey: "a" }, { name: "bob", immichApiKey: "b" }];
      expect(() => parseConfig({ ...base, admin: { users: two } })).toThrow(/eindeutig/);
      expect(() => parseConfig({ ...base, admin: { users: [{ name: "bob" }] } })).toThrow(/immichApiKey.*useSharedKey/);
      // a typo in the key's name must not hand out the shared key
      expect(() => parseConfig({ ...base, admin: { users: [{ name: "bob", immichApiKe: "x" }] } })).toThrow(/immichApiKey.*useSharedKey/);
      expect(() => parseConfig({ ...base, admin: { users: [{ name: "bob", immichApiKey: "" }] } })).toThrow(/leer/);
      expect(() => parseConfig({ ...base, admin: { users: [{ immichApiKey: "x" }] } })).toThrow(/name/);
    });

    it("accepts useSharedKey, but not together with a key", () => {
      const config = parseConfig({ ...base, admin: { users: [{ name: "alice", useSharedKey: true }] } });
      expect(config.admin.users).toEqual([{ name: "alice", useSharedKey: true }]);
      const both = { name: "alice", useSharedKey: true, immichApiKey: "x" };
      expect(() => parseConfig({ ...base, admin: { users: [both] } })).toThrow(/nicht beides/);
      expect(() => parseConfig({ ...base, admin: { users: [{ name: "alice", useSharedKey: false }] } })).toThrow(/useSharedKey/);
    });

    it("falls back to the shared key by default and the fallback can be switched off", () => {
      expect(parseConfig(base).admin.fallbackToGlobalKey).toBe(true);
      expect(parseConfig({ ...base, admin: { fallbackToGlobalKey: false } }).admin.fallbackToGlobalKey).toBe(false);
      expect(() => parseConfig({ ...base, admin: { fallbackToGlobalKey: "nein" } })).toThrow(/fallbackToGlobalKey/);
    });

    it("reads a key from a file", () => {
      const dir = mkdtempSync(join(tmpdir(), "mt-"));
      const path = join(dir, "config.yaml");
      writeFileSync(join(dir, "bob-key"), "from-secret\n");
      writeFileSync(
        path,
        `immich:\n  url: https://a.example\n  apiKey: k\nadmin:\n  users:\n    - name: bob\n      immichApiKeyFile: ${join(dir, "bob-key")}\n`,
      );
      expect(loadConfig({ MEDIATIMELINE_CONFIG: path }).admin.users).toEqual([{ name: "bob", immichApiKey: "from-secret" }]);

      writeFileSync(path, `immich:\n  url: https://a.example\n  apiKey: k\nadmin:\n  users:\n    - name: bob\n      immichApiKeyFile: ${join(dir, "fehlt")}\n`);
      expect(() => loadConfig({ MEDIATIMELINE_CONFIG: path })).toThrow(/nicht lesbar/);
    });
  });

  describe("geopulse.allowedUsers", () => {
    const base = { immich: { url: "https://immich.example.com", apiKey: "k" } };
    const gp = { url: "https://gp.example.com", apiKey: "t" };

    it("is not set by default (every admin user may use GeoPulse) and may be empty (nobody)", () => {
      expect(parseConfig({ ...base, geopulse: gp }).geopulse?.allowedUsers).toBeUndefined();
      expect(parseConfig({ ...base, geopulse: { ...gp, allowedUsers: [] } }).geopulse?.allowedUsers).toEqual([]);
      expect(parseConfig({ ...base, geopulse: { ...gp, allowedUsers: ["christian"] } }).geopulse?.allowedUsers).toEqual(["christian"]);
    });

    it("rejects empty names", () => {
      expect(() => parseConfig({ ...base, geopulse: { ...gp, allowedUsers: [""] } })).toThrow(/allowedUsers/);
    });
  });

  describe("GeoPulse tokens per admin user", () => {
    const base = { immich: { url: "https://immich.example.com", apiKey: "k" } };
    const gp = { url: "https://gp.example.com" };

    it("accepts an own token per user, with or without a shared one", () => {
      const users = [{ name: "alice", useSharedKey: true, geopulseApiKey: "ga" }];
      expect(parseConfig({ ...base, geopulse: { ...gp, apiKey: "t" }, admin: { users } }).admin.users[0]?.geopulseApiKey).toBe("ga");
      expect(parseConfig({ ...base, geopulse: gp, admin: { users } }).geopulse?.apiKey).toBeUndefined();
    });

    it("still needs some token when GeoPulse is configured, and a geopulse section for an own token", () => {
      expect(() => parseConfig({ ...base, geopulse: gp })).toThrow(/geopulse.apiKey fehlt/);
      const users = [{ name: "alice", useSharedKey: true, geopulseApiKey: "ga" }];
      expect(() => parseConfig({ ...base, admin: { users } })).toThrow(/braucht den Abschnitt geopulse/);
    });

    it("reads a token from a file", () => {
      const dir = mkdtempSync(join(tmpdir(), "mt-"));
      const path = join(dir, "config.yaml");
      writeFileSync(join(dir, "ga"), "from-secret\n");
      writeFileSync(
        path,
        `immich:\n  url: https://a.example\n  apiKey: k\ngeopulse:\n  url: https://gp.example.com\nadmin:\n  users:\n    - name: alice\n      useSharedKey: true\n      geopulseApiKeyFile: ${join(dir, "ga")}\n`,
      );
      expect(loadConfig({ MEDIATIMELINE_CONFIG: path }).admin.users[0]?.geopulseApiKey).toBe("from-secret");
      writeFileSync(path, `immich:\n  url: https://a.example\n  apiKey: k\ngeopulse:\n  url: https://gp.example.com\nadmin:\n  users:\n    - name: alice\n      useSharedKey: true\n      geopulseApiKeyFile: ${join(dir, "fehlt")}\n`);
      expect(() => loadConfig({ MEDIATIMELINE_CONFIG: path })).toThrow(/nicht lesbar/);
    });
  });

  it("fails with a readable message when required values are missing", () => {
    expect(() => parseConfig({ immich: { url: "nope" } })).toThrow(/immich\.url[\s\S]*immich\.apiKey/);
  });

  it("loads YAML and lets the environment override secrets", () => {
    const dir = mkdtempSync(join(tmpdir(), "mt-"));
    const path = join(dir, "config.yaml");
    writeFileSync(path, "immich:\n  url: https://a.example\n  apiKey: from-file\nserver:\n  port: 9000\n");
    writeFileSync(join(dir, "secret"), "from-secret\n");

    expect(loadConfig({ MEDIATIMELINE_CONFIG: path }).immich.apiKey).toBe("from-file");
    const config = loadConfig({ MEDIATIMELINE_CONFIG: path, MEDIATIMELINE_IMMICH_API_KEY_FILE: join(dir, "secret") });
    expect(config.immich.apiKey).toBe("from-secret");
    expect(config.server.port).toBe(9000);
    expect(config.geopulse).toBeUndefined();

    const withGeoPulse = loadConfig({
      MEDIATIMELINE_CONFIG: path,
      MEDIATIMELINE_GEOPULSE_URL: "http://geopulse:8080/api/",
      MEDIATIMELINE_GEOPULSE_API_KEY_FILE: join(dir, "secret"),
    });
    expect(withGeoPulse.geopulse).toEqual({ url: "http://geopulse:8080", apiKey: "from-secret", privacyRadiusMeters: 1000 });
  });

  it("has no proxy secret by default and takes one from the environment or a file", () => {
    const dir = mkdtempSync(join(tmpdir(), "mt-"));
    const path = join(dir, "config.yaml");
    writeFileSync(path, "immich:\n  url: https://a.example\n  apiKey: k\n");
    writeFileSync(join(dir, "proxy"), "f".repeat(32) + "\n");

    const plain = loadConfig({ MEDIATIMELINE_CONFIG: path });
    expect(plain.admin.proxySecret).toBeUndefined();
    expect(plain.admin.proxySecretHeader).toBe("X-Proxy-Auth");
    expect(loadConfig({ MEDIATIMELINE_CONFIG: path, MEDIATIMELINE_PROXY_SECRET_FILE: join(dir, "proxy") }).admin.proxySecret).toBe(
      "f".repeat(32),
    );
    expect(loadConfig({ MEDIATIMELINE_CONFIG: path, MEDIATIMELINE_PROXY_SECRET: "e".repeat(32) }).admin.proxySecret).toBe("e".repeat(32));
  });

  it("refuses a proxy secret shorter than 32 characters", () => {
    expect(() => parseConfig({ immich: { url: "https://a.example", apiKey: "k" }, admin: { proxySecret: "kurz" } })).toThrow(
      /admin\.proxySecret/,
    );
  });

  describe("OpenID Connect", () => {
    const base = { immich: { url: "https://i.example", apiKey: "k" }, server: { publicBaseUrl: "https://t.example" } };
    const oidc = { issuer: "https://id.example/", clientId: "mt", clientSecret: "s" };

    it("is off by default and has defaults when it is set", () => {
      expect(parseConfig(base).admin.oidc).toBeUndefined();
      const config = parseConfig({ ...base, admin: { oidc } });
      expect(config.admin.oidc).toEqual({
        issuer: "https://id.example",
        clientId: "mt",
        clientSecret: "s",
        scopes: ["openid", "profile", "email", "groups"],
        usernameClaim: "preferred_username",
        groupsClaim: "groups",
        sessionHours: 12,
      });
    });

    it("needs server.publicBaseUrl for the return address", () => {
      expect(() => parseConfig({ immich: base.immich, admin: { oidc } })).toThrow(/publicBaseUrl/);
    });

    it("accepts http only for a provider on this machine", () => {
      expect(() => parseConfig({ ...base, admin: { oidc: { ...oidc, issuer: "http://id.example" } } })).toThrow(/admin\.oidc\.issuer/);
      expect(parseConfig({ ...base, admin: { oidc: { ...oidc, issuer: "http://127.0.0.1:9000" } } }).admin.oidc?.issuer).toBe(
        "http://127.0.0.1:9000",
      );
    });

    it("reads the client secret from the environment or a file", () => {
      const dir = mkdtempSync(join(tmpdir(), "mt-"));
      const path = join(dir, "config.yaml");
      writeFileSync(
        path,
        "immich:\n  url: https://a.example\n  apiKey: k\nserver:\n  publicBaseUrl: https://t.example\nadmin:\n  oidc:\n    issuer: https://id.example\n    clientId: mt\n",
      );
      writeFileSync(join(dir, "secret"), "from-file\n");
      expect(loadConfig({ MEDIATIMELINE_CONFIG: path }).admin.oidc?.clientSecret).toBeUndefined();
      expect(loadConfig({ MEDIATIMELINE_CONFIG: path, MEDIATIMELINE_OIDC_CLIENT_SECRET_FILE: join(dir, "secret") }).admin.oidc?.clientSecret).toBe("from-file");
      expect(loadConfig({ MEDIATIMELINE_CONFIG: path, MEDIATIMELINE_OIDC_CLIENT_SECRET: "from-env" }).admin.oidc?.clientSecret).toBe("from-env");
    });
  });
});
