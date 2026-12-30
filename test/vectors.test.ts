/** Conformance with the vectors published by the protocol specification. */

import { describe, expect, it, test } from 'vitest';
import addressing from '../spec/vectors/addressing.json' with { type: 'json' };
import encoding from '../spec/vectors/encoding.json' with { type: 'json' };
import pacing from '../spec/vectors/pacing.json' with { type: 'json' };
import parsing from '../spec/vectors/parsing.json' with { type: 'json' };
import {
  DEFAULT_PACING,
  decodeFrame,
  encodeFrame,
  type Grid,
  type Hold,
  indexToPosition,
  ProtocolError,
  positionToIndex,
  splitFrame,
} from '../src/index.ts';
import { Pacer } from '../src/pacing.ts';

describe('addressing', () => {
  test.each(Object.entries(addressing.grids))('%s', (name, { positions }) => {
    const grid = name as Grid;
    expect(positions.map((_, index) => indexToPosition(index, grid))).toEqual(positions);
    expect(positions.map((position) => positionToIndex(position, grid))).toEqual([
      ...positions.keys(),
    ]);
  });

  test.each(addressing.invalid_positions)('rejects $position on $grid', ({ grid, position }) => {
    expect(() => positionToIndex(position, grid as Grid)).toThrow(ProtocolError);
  });

  test.each(addressing.invalid_indices)('rejects $index on $grid', ({ grid, index }) => {
    expect(() => indexToPosition(index, grid as Grid)).toThrow(ProtocolError);
  });

  it('rejects an index that is not an integer', () => {
    expect(() => indexToPosition(1.5)).toThrow(ProtocolError);
    expect(() => indexToPosition(Number.NaN)).toThrow(ProtocolError);
  });
});

describe('encoding', () => {
  test.each(encoding.valid)('$id', ({ holds, grid, flags, frame, chunks }) => {
    const actual = encodeFrame(holds as Hold[], { grid: grid as Grid, flags });
    expect(actual).toBe(frame);
    expect(splitFrame(actual).map((chunk) => new TextDecoder().decode(chunk))).toEqual(chunks);
  });

  test.each(encoding.invalid)('rejects $id', ({ holds, grid, flags }) => {
    expect(() => encodeFrame(holds as Hold[], { grid: grid as Grid, flags })).toThrow(
      ProtocolError,
    );
  });

  test.each(['S', 'toString', undefined])('rejects the hold type %s', (type) => {
    const hold = { position: 'A1', type } as unknown as Hold;
    expect(() => encodeFrame([hold])).toThrow(ProtocolError);
  });
});

describe('parsing', () => {
  test.each(parsing.valid)('$id', ({ frame, grid, flags, holds }) => {
    expect(decodeFrame(frame, { grid: grid as Grid })).toEqual({ flags, holds });
  });

  test.each(parsing.malformed)('rejects $id', ({ frame, grid }) => {
    expect(() => decodeFrame(frame, { grid: grid as Grid })).toThrow(ProtocolError);
  });
});

describe('pacing', () => {
  it('has the recommended parameters', () => {
    expect(DEFAULT_PACING).toEqual({
      chunksPerSecond: pacing.parameters.chunks_per_second,
      burstChunks: pacing.parameters.burst_chunks,
      oversizeInterval: pacing.parameters.oversize_interval_ms,
    });
  });

  test.each(pacing.cases)('$id', ({ frames }) => {
    const pacer = new Pacer();
    for (const { at_ms, chunks, start_ms } of frames) {
      const start = at_ms + pacer.delay(at_ms);
      pacer.started(chunks, start);
      expect(Math.abs(start - start_ms)).toBeLessThanOrEqual(pacing.tolerance_ms);
    }
  });

  test.each([
    { chunksPerSecond: 0 },
    { burstChunks: 0 },
    { oversizeInterval: -1 },
    { chunksPerSecond: Number.NaN },
  ])('rejects %o', (invalid) => {
    expect(() => new Pacer(invalid)).toThrow(RangeError);
  });
});
