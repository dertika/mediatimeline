import type { AdminUser } from "../auth/adminGuard.js";
import type { Config } from "../config.js";
import { AlbumCache } from "./cache.js";
import { ImmichClient } from "./client.js";

/** An Immich access: the API key's client and the album cache that goes with it. */
export interface Tenant {
  client: ImmichClient;
  cache: AlbumCache;
}

/**
 * One Immich access per owner of links. Admin users listed in `admin.users` have a key of
 * their own and see only what it can see; everyone else (and every link created before
 * there were users) works with `immich.apiKey`, the shared owner `null`.
 */
export class Tenants {
  private readonly byName = new Map<string, Tenant>();
  /** Users listed with `useSharedKey`: they work with the shared key and its pool of links. */
  private readonly sharedUsers = new Set<string>();
  private readonly fallback: boolean;

  constructor(
    private readonly shared: Tenant,
    config: Config,
    makeCache: (client: ImmichClient) => AlbumCache,
  ) {
    this.fallback = config.admin.fallbackToGlobalKey;
    for (const user of config.admin.users) {
      if (user.immichApiKey === undefined) {
        this.sharedUsers.add(user.name);
        continue;
      }
      const client = new ImmichClient(config.immich.url, user.immichApiKey);
      this.byName.set(user.name, { client, cache: makeCache(client) });
    }
  }

  /** Whether users are told apart; with no users and the fallback on, the admin page behaves as before. */
  get multiUser(): boolean {
    return this.byName.size > 0 || this.sharedUsers.size > 0 || !this.fallback;
  }

  /** Whether somebody is able to manage the shared pool of links (an unlisted user with the fallback on, or `useSharedKey`). */
  get poolHasManager(): boolean {
    return this.fallback || this.sharedUsers.size > 0;
  }

  /** Whether this admin user may work with Immich at all: listed, or anybody while the fallback is on. */
  hasAccess(user: Pick<AdminUser, "name"> | undefined): boolean {
    return this.fallback || (!!user && (this.byName.has(user.name) || this.sharedUsers.has(user.name)));
  }

  /** Owner of the links an admin user creates and sees: the name with an own key, else null. */
  ownerOf(user: Pick<AdminUser, "name"> | undefined): string | null {
    return user && this.byName.has(user.name) ? user.name : null;
  }

  /** The Immich access of an owner; an owner no longer in the configuration falls back to the shared key. */
  forOwner(owner: string | null): Tenant {
    return (owner !== null && this.byName.get(owner)) || this.shared;
  }

  /** Whether this owner still has an own key (a link of a removed user is served by the shared key). */
  has(owner: string): boolean {
    return this.byName.has(owner);
  }
}
