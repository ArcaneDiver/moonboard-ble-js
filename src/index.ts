/**
 * Light up a MoonBoard LED system over Bluetooth Low Energy.
 *
 * {@link MoonBoard} is the client. In a browser, `connect` from `moonboard-ble/web` returns one. The
 * functions {@link encodeFrame}, {@link decodeFrame} and {@link splitFrame} give direct access to the
 * protocol, without Bluetooth.
 *
 * @module index
 */

export { type BoardOptions, MoonBoard, type ShowOptions, type Transport } from './board.ts';
export {
  BluetoothUnavailableError,
  BoardConnectionError,
  BoardNotFoundError,
  MoonBoardError,
  ProtocolError,
  UnsupportedControllerError,
} from './errors.ts';
export { DEFAULT_PACING, type Pacing } from './pacing.ts';
export {
  decodeFrame,
  type EncodeOptions,
  encodeFrame,
  end,
  type Frame,
  type Grid,
  type Hold,
  type HoldType,
  indexToPosition,
  move,
  positionToIndex,
  splitFrame,
  start,
} from './protocol.ts';
