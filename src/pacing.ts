/**
 * How fast a controller can be fed (section 7 of the specification).
 *
 * A controller that receives too much drops the connection, and can stay unreachable until its
 * power is removed. The defaults are what an official controller was measured to sustain. Raise
 * them only for a controller that you know can take more.
 */
export interface Pacing {
  /** Sustained rate. A frame of up to 12 holds or so takes 1 to 3 chunks. Default: 18. */
  readonly chunksPerSecond: number;
  /** Largest frame that can be streamed at that rate, in chunks. Default: 3. */
  readonly burstChunks: number;
  /** Minimum time after a frame larger than `burstChunks`, in milliseconds. Default: 1000. */
  readonly oversizeInterval: number;
}

/** The pacing that is safe for an official controller. */
export const DEFAULT_PACING: Pacing = Object.freeze({
  chunksPerSecond: 18,
  burstChunks: 3,
  oversizeInterval: 1000,
});

/** Applies a pacing to a sequence of frames. Times are in milliseconds. */
export class Pacer {
  readonly #pacing: Pacing;
  #ready = Number.NEGATIVE_INFINITY;

  constructor(pacing: Partial<Pacing> = {}) {
    this.#pacing = { ...DEFAULT_PACING, ...pacing };
    const { chunksPerSecond, burstChunks, oversizeInterval } = this.#pacing;
    if (!(chunksPerSecond > 0)) throw new RangeError('chunksPerSecond must be positive');
    if (!(burstChunks >= 1)) throw new RangeError('burstChunks must be at least 1');
    if (!(oversizeInterval >= 0)) throw new RangeError('oversizeInterval must not be negative');
  }

  /** Return how long to wait before the next frame can start. */
  delay(now: number): number {
    return Math.max(0, this.#ready - now);
  }

  /** Record that a frame has just started. */
  started(chunks: number, now: number): void {
    const { chunksPerSecond, burstChunks, oversizeInterval } = this.#pacing;
    const interval = (chunks * 1000) / chunksPerSecond;
    this.#ready = now + (chunks > burstChunks ? Math.max(interval, oversizeInterval) : interval);
  }
}
