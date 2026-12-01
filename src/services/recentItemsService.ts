export interface RecentItem {
  id: string;
  title: string;
  subtitle: string;
  module: string;
  recordId: string;
  timestamp: number;
}

const RECENT_ITEMS_STORAGE_PREFIX = 'irm_recent_items_v2_';
const LEGACY_RECENT_ITEMS_KEY = 'irm_recent_items_v1';
const MAX_RECENT_ITEMS = 15;

export class RecentItemsService {
  private static currentUserId: string | null = null;

  public static setActiveUserContext(userId: string | null): void {
    this.currentUserId = userId;
  }

  public static getActiveUserContext(): string | null {
    return this.currentUserId;
  }

  private static resolveStorageKey(userId?: string | null): string | null {
    const resolved = userId !== undefined ? userId : this.currentUserId;
    if (!resolved) return null;
    return `${RECENT_ITEMS_STORAGE_PREFIX}${resolved}`;
  }

  public static getRecentItems(
    userId?: string | null,
    allowedModules?: Set<string> | string[]
  ): RecentItem[] {
    if (typeof window === 'undefined') return [];
    const key = this.resolveStorageKey(userId);
    if (!key) return [];
    try {
      // Remove legacy global unscoped key so data never leaks across users
      if (window.localStorage.getItem(LEGACY_RECENT_ITEMS_KEY)) {
        window.localStorage.removeItem(LEGACY_RECENT_ITEMS_KEY);
      }
      const raw = window.localStorage.getItem(key);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      if (!allowedModules) return parsed;
      const allowedSet = allowedModules instanceof Set ? allowedModules : new Set(allowedModules);
      return parsed.filter((item: RecentItem) => allowedSet.has(item.module));
    } catch {
      return [];
    }
  }

  public static addRecentItem(item: Omit<RecentItem, 'timestamp'>, userId?: string | null): void {
    if (typeof window === 'undefined') return;
    const key = this.resolveStorageKey(userId);
    if (!key) return;
    try {
      const items = this.getRecentItems(userId);
      const filtered = items.filter((i) => !(i.module === item.module && i.recordId === item.recordId));
      const newItem: RecentItem = {
        ...item,
        timestamp: Date.now(),
      };
      filtered.unshift(newItem);
      const trimmed = filtered.slice(0, MAX_RECENT_ITEMS);
      window.localStorage.setItem(key, JSON.stringify(trimmed));
    } catch {
      // ignore storage quota errors
    }
  }

  public static removeRecentItem(module: string, recordId: string, userId?: string | null): void {
    if (typeof window === 'undefined') return;
    const key = this.resolveStorageKey(userId);
    if (!key) return;
    try {
      const items = this.getRecentItems(userId);
      const filtered = items.filter((i) => !(i.module === module && i.recordId === recordId));
      window.localStorage.setItem(key, JSON.stringify(filtered));
    } catch {
      // ignore
    }
  }

  public static clearRecentItems(userId?: string | null): void {
    if (typeof window === 'undefined') return;
    const key = this.resolveStorageKey(userId);
    try {
      if (key) {
        window.localStorage.removeItem(key);
      }
      window.localStorage.removeItem(LEGACY_RECENT_ITEMS_KEY);
    } catch {
      // ignore
    }
  }
}
