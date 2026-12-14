/**
 * Typed key-value wrapper over `browser.storage.local`.
 *
 * Repositories depend on the {@link KeyValueStorage} interface rather than this
 * concrete class, so they can be unit-tested with an in-memory fake.
 */

import browser from 'webextension-polyfill';

export interface KeyValueStorage {
  get<T>(key: string): Promise<T | undefined>;
  set<T>(key: string, value: T): Promise<void>;
  remove(key: string): Promise<void>;
}

/** `browser.storage.local`-backed {@link KeyValueStorage}. */
export class StorageService implements KeyValueStorage {
  async get<T>(key: string): Promise<T | undefined> {
    const result = await browser.storage.local.get(key);
    const value: unknown = result[key];
    return value as T | undefined;
  }

  async set<T>(key: string, value: T): Promise<void> {
    await browser.storage.local.set({ [key]: value });
  }

  async remove(key: string): Promise<void> {
    await browser.storage.local.remove(key);
  }
}
