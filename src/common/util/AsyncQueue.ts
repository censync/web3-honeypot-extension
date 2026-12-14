/**
 * Serializes async operations: each runs only after the previous one settles, so
 * read-modify-write sequences cannot interleave. A failed operation rejects to its
 * caller but never wedges the queue (the chain advances on the caught variant).
 */
export class AsyncQueue {
  private tail: Promise<unknown> = Promise.resolve();

  run<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.tail.then(operation);
    this.tail = result.catch(() => undefined);
    return result;
  }
}
