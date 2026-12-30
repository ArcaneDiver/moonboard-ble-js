import { BoardConnectionError } from './errors.ts';
import { Pacer, type Pacing } from './pacing.ts';
import { encodeFrame, type Grid, type Hold, splitFrame } from './protocol.ts';

/**
 * An open Bluetooth connection to a controller.
 *
 * Implement this interface to use the library where Web Bluetooth is not available, for example in
 * React Native or in Node.js.
 */
export interface Transport {
  /**
   * Write one chunk, of 20 bytes at most, to the write characteristic of the controller. Write
   * without response if the characteristic allows it.
   */
  write(chunk: Uint8Array<ArrayBuffer>): Promise<void>;
  /** Close the connection. */
  disconnect(): Promise<void>;
  /** Resolves when the connection ends, whatever the reason. Never rejects. */
  readonly closed: Promise<void>;
}

/** Options of {@link MoonBoard}. */
export interface BoardOptions {
  /** The size of the board. Default: `standard`. */
  readonly grid?: Grid;
  /**
   * How fast frames can be sent. `null` removes every limit, which is only safe with a controller
   * that you know can take it. Default: `DEFAULT_PACING`.
   */
  readonly pacing?: Partial<Pacing> | null;
  /** Time limit for each write and to disconnect, in milliseconds. Default: 2000. */
  readonly writeTimeout?: number;
}

/** Options of {@link MoonBoard.show}. */
export interface ShowOptions {
  /**
   * Configuration flags, for example `['D']` to ask for the additional LEDs. Not known to work on
   * official controllers.
   */
  readonly flags?: Iterable<string>;
}

/** A connected MoonBoard LED controller. In a browser, get one from `connect`. */
export class MoonBoard implements AsyncDisposable {
  /** Resolves when the connection ends, whether it was lost or closed. Never rejects. */
  readonly closed: Promise<void>;

  readonly #transport: Transport;
  readonly #grid: Grid | undefined;
  readonly #pacer: Pacer | undefined;
  readonly #writeTimeout: number;
  #connected = true;
  /** Settles when the frames requested so far are done: their chunks must never mix. */
  #queue: Promise<unknown> = Promise.resolve();

  constructor(transport: Transport, options: BoardOptions = {}) {
    this.#transport = transport;
    this.#grid = options.grid;
    this.#pacer = options.pacing === null ? undefined : new Pacer(options.pacing);
    this.#writeTimeout = options.writeTimeout ?? 2000;
    this.closed = transport.closed.then(() => {
      this.#connected = false;
    });
  }

  /** Whether the connection is open. */
  get connected(): boolean {
    return this.#connected;
  }

  /**
   * Light some holds and turn off all the others.
   *
   * Waits for as long as needed to respect the pacing. When the promise resolves the frame was
   * sent: the controller does not confirm that it was drawn.
   *
   * @param holds - The holds to light, in any order.
   * @throws {@link ProtocolError} if a hold or a flag is not valid. Nothing is sent.
   * @throws {@link BoardConnectionError} if the connection is closed, or was lost.
   */
  async show(holds: Iterable<Hold>, options: ShowOptions = {}): Promise<void> {
    const chunks = splitFrame(encodeFrame(holds, { grid: this.#grid, flags: options.flags }));
    await this.#enqueue(() => this.#send(chunks));
  }

  /**
   * Turn off all the holds.
   *
   * @throws {@link BoardConnectionError} if the connection is closed, or was lost.
   */
  async clear(): Promise<void> {
    await this.show([]);
  }

  /**
   * Close the connection. Does nothing if it is already closed.
   *
   * Frames that were already requested are sent first. The wall is not cleared: call `clear` before
   * this method to turn it off.
   */
  async disconnect(): Promise<void> {
    await this.#enqueue(() => this.#close());
  }

  /** Same as {@link disconnect}, for `await using`. */
  async [Symbol.asyncDispose](): Promise<void> {
    await this.disconnect();
  }

  #enqueue(work: () => Promise<void>): Promise<void> {
    const result = this.#queue.then(work);
    this.#queue = result.catch(() => {});
    return result;
  }

  async #send(chunks: readonly Uint8Array<ArrayBuffer>[]): Promise<void> {
    if (this.#pacer) {
      let delay = this.#pacer.delay(performance.now());
      // Timers drop fractions and can fire early: round up, and check again after waiting.
      while (this.#connected && delay > 0) {
        await new Promise((resolve) => setTimeout(resolve, Math.ceil(delay)));
        delay = this.#pacer.delay(performance.now());
      }
    }
    if (!this.#connected) throw new BoardConnectionError('not connected');
    this.#pacer?.started(chunks.length, performance.now());
    try {
      for (const chunk of chunks) {
        await withTimeout(this.#transport.write(chunk), this.#writeTimeout);
      }
    } catch (cause) {
      // The controller may be holding half a frame: start afresh.
      await this.#close();
      throw new BoardConnectionError('the connection was lost', { cause });
    }
  }

  async #close(): Promise<void> {
    if (!this.#connected) return;
    this.#connected = false;
    // Nothing useful can be done if this fails: the connection is over either way.
    await withTimeout(this.#transport.disconnect(), this.#writeTimeout).catch(() => {});
  }
}

/** Reject if a promise takes too long, because a radio in trouble may never answer. */
export async function withTimeout<T>(promise: Promise<T>, milliseconds: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`no answer in ${milliseconds} ms`)), milliseconds);
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    clearTimeout(timer);
  }
}
