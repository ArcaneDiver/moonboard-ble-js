/*
 * The frame protocol: pure functions, no input or output. Section numbers refer to
 * https://github.com/ArcaneDiver/moonboard-protocol/blob/main/SPEC.md
 */

import { ProtocolError } from './errors.ts';

const COLUMNS = 'ABCDEFGHIJK';
const CHUNK_SIZE = 20;
const ROWS = { standard: 18, mini: 12 } as const;
const LETTERS = {
  start: 'S',
  move: 'P',
  end: 'E',
  left: 'L',
  right: 'R',
  match: 'M',
  foot: 'F',
} as const;
const TYPES = new Map(Object.entries(LETTERS).map(([type, letter]) => [letter, type as HoldType]));

const POSITION = /^([A-K])([1-9][0-9]?)$/;
const FLAG = /^[A-Z]$/;
const FRAME =
  /^(?:~([A-Z](?:,[A-Z])*)\*)?l#([SPELRMF](?:0|[1-9][0-9]{0,2})(?:,[SPELRMF](?:0|[1-9][0-9]{0,2}))*)?#$/;

/** The size of the board: `standard` is A1 to K18, `mini` is A1 to K12. */
export type Grid = 'standard' | 'mini';

/**
 * The role of a hold, which decides its colour.
 *
 * `start` (green), `move` (blue) and `end` (red) work on every controller. `left` (violet),
 * `right` (blue), `match` (pink) and `foot` (cyan) are known to work only on controllers with DIY
 * firmware.
 */
export type HoldType = 'start' | 'move' | 'end' | 'left' | 'right' | 'match' | 'foot';

/** A hold to light. */
export interface Hold {
  /** Column and row as printed on the board, for example `F7`. */
  readonly position: string;
  /** The role of the hold. */
  readonly type: HoldType;
}

/** The contents of a decoded frame. */
export interface Frame {
  /** The holds that are lit, in the order in which they were sent. */
  readonly holds: readonly Hold[];
  /** The configuration flags, for example `['D']`. */
  readonly flags: readonly string[];
}

/** Options of {@link encodeFrame}. */
export interface EncodeOptions {
  /** The size of the board. Default: `standard`. */
  readonly grid?: Grid | undefined;
  /** One-letter configuration flags, for example `['D']`. Default: none. */
  readonly flags?: Iterable<string> | undefined;
}

/** Return a start hold, lit in green. */
export function start(position: string): Hold {
  return { position, type: 'start' };
}

/** Return an intermediate hold, lit in blue. */
export function move(position: string): Hold {
  return { position, type: 'move' };
}

/** Return an end hold, lit in red. */
export function end(position: string): Hold {
  return { position, type: 'end' };
}

/**
 * Return the LED index of a position.
 *
 * The LED strip starts at A1 and snakes up and down the columns (section 5).
 *
 * @throws {@link ProtocolError} if the position is not on this board.
 */
export function positionToIndex(position: string, grid: Grid = 'standard'): number {
  const rows = ROWS[grid];
  const match = POSITION.exec(position);
  if (!match || Number(match[2]) > rows) {
    throw new ProtocolError(
      `invalid position ${JSON.stringify(position)}: expected A1 to K${rows}`,
    );
  }
  const column = COLUMNS.indexOf(match[1] as string);
  const row = Number(match[2]) - 1;
  return column * rows + (column % 2 === 0 ? row : rows - 1 - row);
}

/**
 * Return the position lit by an LED index.
 *
 * @throws {@link ProtocolError} if the index is not on this board.
 */
export function indexToPosition(index: number, grid: Grid = 'standard'): string {
  const rows = ROWS[grid];
  const size = COLUMNS.length * rows;
  if (!Number.isInteger(index) || index < 0 || index >= size) {
    throw new ProtocolError(`invalid index ${index}: expected 0 to ${size - 1}`);
  }
  const column = Math.floor(index / rows);
  const offset = index % rows;
  return `${COLUMNS[column]}${column % 2 === 0 ? offset + 1 : rows - offset}`;
}

/**
 * Encode holds as a frame (section 4).
 *
 * @param holds - The holds to light, in any order. All the others are turned off.
 * @throws {@link ProtocolError} if a position is not on the board or appears twice, or a hold type
 * or a flag is not valid.
 */
export function encodeFrame(holds: Iterable<Hold>, options: EncodeOptions = {}): string {
  const letters = new Map<number, string>();
  for (const { position, type } of holds) {
    const index = positionToIndex(position, options.grid);
    if (letters.has(index)) throw new ProtocolError(`position ${position} appears more than once`);
    if (!Object.hasOwn(LETTERS, type)) throw new ProtocolError(`invalid hold type ${type}`);
    letters.set(index, LETTERS[type]);
  }

  const flags = [...(options.flags ?? [])];
  for (const flag of flags) {
    if (!FLAG.test(flag)) {
      throw new ProtocolError(`invalid flag ${JSON.stringify(flag)}: expected one letter, A to Z`);
    }
  }

  const config = flags.length > 0 ? `~${flags.join(',')}*` : '';
  const body = [...letters]
    .sort(([a], [b]) => a - b)
    .map(([index, letter]) => `${letter}${index}`)
    .join(',');
  return `${config}l#${body}#`;
}

/**
 * Decode a frame. Useful for tests, simulators and DIY controllers.
 *
 * @throws {@link ProtocolError} if the frame is malformed, or lists an index that is not on the
 * board or appears twice.
 */
export function decodeFrame(frame: string, options: { readonly grid?: Grid } = {}): Frame {
  const match = FRAME.exec(frame);
  if (!match) throw new ProtocolError(`malformed frame ${JSON.stringify(frame)}`);
  const holds = (match[2]?.split(',') ?? []).map((token) => ({
    position: indexToPosition(Number(token.slice(1)), options.grid),
    type: TYPES.get(token.charAt(0) as (typeof LETTERS)[HoldType]) as HoldType,
  }));
  if (new Set(holds.map((hold) => hold.position)).size !== holds.length) {
    throw new ProtocolError(`frame ${JSON.stringify(frame)} lists the same index twice`);
  }
  return { holds, flags: match[1]?.split(',') ?? [] };
}

/** Split a frame into the chunks to write, of 20 bytes at most (section 6). */
export function splitFrame(frame: string): Uint8Array<ArrayBuffer>[] {
  const data = new TextEncoder().encode(frame);
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  for (let i = 0; i < data.length; i += CHUNK_SIZE) chunks.push(data.slice(i, i + CHUNK_SIZE));
  return chunks;
}
