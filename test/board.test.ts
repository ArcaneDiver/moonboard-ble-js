/**
 * Behaviour of the client against a simulated connection. The failures simulated here were all
 * seen on a real controller.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BoardConnectionError,
  end,
  MoonBoard,
  move,
  ProtocolError,
  start,
  type Transport,
} from '../src/index.ts';

const ELEVEN_HOLDS = [...'ABCDEFGHIJK'].map((column) => move(`${column}9`));
const ELEVEN_HOLDS_FRAME = 'l#P8,P27,P44,P63,P80,P99,P116,P135,P152,P171,P188#';
const NEVER = new Promise<never>(() => {});

class FakeTransport implements Transport {
  readonly writes: { data: string; at: number }[] = [];
  readonly closed: Promise<void>;
  disconnects = 0;
  drop!: () => void;
  onWrite: () => Promise<void> = async () => {};
  onDisconnect: () => Promise<void> = async () => this.drop();

  constructor() {
    this.closed = new Promise((resolve) => {
      this.drop = resolve;
    });
  }

  get received(): string {
    return this.writes.map(({ data }) => data).join('');
  }

  async write(chunk: Uint8Array): Promise<void> {
    await this.onWrite();
    this.writes.push({ data: new TextDecoder().decode(chunk), at: performance.now() });
  }

  async disconnect(): Promise<void> {
    this.disconnects += 1;
    await this.onDisconnect();
  }
}

let transport: FakeTransport;

beforeEach(() => {
  vi.useFakeTimers();
  transport = new FakeTransport();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('show', () => {
  it('sends a frame', async () => {
    await new MoonBoard(transport).show([start('A1'), move('F18'), end('K18')]);
    expect(transport.received).toBe('l#S0,P90,E197#');
  });

  it('splits long frames', async () => {
    await new MoonBoard(transport).show(ELEVEN_HOLDS);
    expect(transport.writes.map(({ data }) => data.length)).toEqual([20, 20, 10]);
  });

  it('uses the grid and the flags', async () => {
    await new MoonBoard(transport, { grid: 'mini' }).show([start('B12')], { flags: ['D'] });
    expect(transport.received).toBe('~D*l#S12#');
  });

  it('sends nothing when a hold is not valid', async () => {
    const board = new MoonBoard(transport);
    await expect(board.show([move('Z99')])).rejects.toThrow(ProtocolError);
    expect(transport.writes).toEqual([]);
    expect(board.connected).toBe(true);
  });

  it('paces the frames', async () => {
    const board = new MoonBoard(transport);
    const frames = [1, 2, 3].map(() => board.show(ELEVEN_HOLDS));
    await vi.runAllTimersAsync();
    await Promise.all(frames);
    const starts = transport.writes.filter((_, i) => i % 3 === 0).map(({ at }) => at);
    expect((starts[1] as number) - (starts[0] as number)).toBeGreaterThanOrEqual(1000 / 6);
    expect((starts[2] as number) - (starts[1] as number)).toBeGreaterThanOrEqual(1000 / 6);
    expect((starts[2] as number) - (starts[0] as number)).toBeLessThan(400);
  });

  it('can run without pacing', async () => {
    const board = new MoonBoard(transport, { pacing: null });
    const before = performance.now();
    for (let i = 0; i < 50; i++) await board.show(ELEVEN_HOLDS);
    expect(performance.now()).toBe(before);
  });

  it('never mixes the chunks of two frames', async () => {
    transport.onWrite = () => new Promise((resolve) => setTimeout(resolve, 5));
    const board = new MoonBoard(transport, { pacing: null });
    const frames = [1, 2, 3].map(() => board.show(ELEVEN_HOLDS));
    await vi.runAllTimersAsync();
    await Promise.all(frames);
    expect(transport.received).toBe(ELEVEN_HOLDS_FRAME.repeat(3));
  });
});

describe('disconnect', () => {
  it('leaves the wall as it is', async () => {
    const board = new MoonBoard(transport);
    await board.show([move('A1')]);
    await board.disconnect();
    expect(transport.received).toBe('l#P0#');
    expect(board.connected).toBe(false);
    await board.closed;
  });

  it('sends the frames already requested first', async () => {
    const board = new MoonBoard(transport);
    const frame = board.clear();
    await board.disconnect();
    await frame;
    expect(transport.received).toBe('l##');
  });

  it('can be called twice', async () => {
    const board = new MoonBoard(transport);
    await board.disconnect();
    await board.disconnect();
    expect(transport.disconnects).toBe(1);
  });

  it('happens at the end of an `await using` block', async () => {
    {
      await using board = new MoonBoard(transport);
      expect(board.connected).toBe(true);
    }
    expect(transport.disconnects).toBe(1);
  });

  it('does not hang', async () => {
    transport.onDisconnect = () => NEVER;
    const board = new MoonBoard(transport);
    const done = board.disconnect();
    await vi.advanceTimersByTimeAsync(2000);
    await done;
    expect(board.connected).toBe(false);
  });
});

describe('when things go wrong', () => {
  it('closes the connection after a failed write', async () => {
    const cause = new Error('no');
    transport.onWrite = () => Promise.reject(cause);
    const board = new MoonBoard(transport);
    await expect(board.clear()).rejects.toMatchObject({ name: 'BoardConnectionError', cause });
    expect(board.connected).toBe(false);
    expect(transport.disconnects).toBe(1);
  });

  it('gives up on a radio that stops answering', async () => {
    transport.onWrite = () => NEVER;
    transport.onDisconnect = () => NEVER;
    const board = new MoonBoard(transport, { writeTimeout: 100 });
    const failure = expect(board.clear()).rejects.toThrow(BoardConnectionError);
    await vi.advanceTimersByTimeAsync(200);
    await failure;
    expect(board.connected).toBe(false);
  });

  it('refuses to send after losing the link', async () => {
    const board = new MoonBoard(transport);
    transport.drop();
    await board.closed;
    expect(board.connected).toBe(false);
    await expect(board.clear()).rejects.toThrow('not connected');
    await board.disconnect();
    expect(transport.disconnects).toBe(0);
  });

  it('notices that the link was lost while waiting to send', async () => {
    const board = new MoonBoard(transport);
    await board.show(ELEVEN_HOLDS);
    const failure = expect(board.clear()).rejects.toThrow('not connected');
    transport.drop();
    await vi.runAllTimersAsync();
    await failure;
    expect(transport.received).toBe(ELEVEN_HOLDS_FRAME);
  });

  it('keeps working after a frame that was not valid', async () => {
    const board = new MoonBoard(transport);
    await expect(board.show([move('Z99')])).rejects.toThrow();
    await board.clear();
    expect(transport.received).toBe('l##');
  });
});
