import type { KeyValueStorage } from '../../src/common/storage/StorageService';

/** In-memory {@link KeyValueStorage} used to unit-test repositories/services. */
export class MemoryStorage implements KeyValueStorage {
  private readonly map = new Map<string, unknown>();

  get<T>(key: string): Promise<T | undefined> {
    return Promise.resolve(this.map.get(key) as T | undefined);
  }

  set<T>(key: string, value: T): Promise<void> {
    this.map.set(key, value);
    return Promise.resolve();
  }

  remove(key: string): Promise<void> {
    this.map.delete(key);
    return Promise.resolve();
  }
}
