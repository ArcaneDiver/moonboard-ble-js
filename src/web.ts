/**
 * Connect to a MoonBoard from a browser, with Web Bluetooth.
 *
 * @module web
 */

import { type BoardOptions, MoonBoard, type Transport, withTimeout } from './board.ts';
import {
  BluetoothUnavailableError,
  BoardConnectionError,
  BoardNotFoundError,
  UnsupportedControllerError,
} from './errors.ts';

const CONTROLLERS = [
  // Nordic UART
  ['6e400001-b5a3-f393-e0a9-e50e24dcca9e', '6e400002-b5a3-f393-e0a9-e50e24dcca9e'],
  // RedBearLab
  ['713d0000-503e-4c75-ba94-3148f18d941e', '713d0003-503e-4c75-ba94-3148f18d941e'],
] as const;
const PRO_SERVICE = '7a112233-4455-6677-8899-aabbccddee01';

/** Options of {@link connect}. */
export interface ConnectOptions extends BoardOptions {
  /** A device that the user already chose. By default, the browser asks. */
  readonly device?: BluetoothDevice;
  /**
   * Which devices the browser offers. By default, those whose name starts with "MoonBoard". Useful
   * for a DIY controller with another name.
   */
  readonly filters?: BluetoothLEScanFilter[];
  /** Time limit to connect, once a device is chosen, in milliseconds. Default: 20000. */
  readonly connectTimeout?: number;
}

/** Whether this browser offers Web Bluetooth. */
export function isSupported(): boolean {
  return typeof navigator !== 'undefined' && navigator.bluetooth !== undefined;
}

/**
 * Ask the user to choose a MoonBoard and connect to it.
 *
 * Browsers only allow this in response to a user action, such as a click.
 *
 * @throws `BluetoothUnavailableError` if the browser does not offer Web Bluetooth.
 * @throws `BoardNotFoundError` if the user does not choose a device.
 * @throws `BoardConnectionError` if the connection fails.
 * @throws `UnsupportedControllerError` if the device speaks another protocol.
 */
export async function connect(options: ConnectOptions = {}): Promise<MoonBoard> {
  const device = options.device ?? (await choose(options.filters));
  const gatt = device.gatt;
  if (!gatt) throw new BoardConnectionError('the browser does not allow connecting to this device');

  const closed = new Promise<void>((resolve) => {
    device.addEventListener('gattserverdisconnected', () => resolve(), { once: true });
  });
  try {
    const characteristic = await withTimeout(open(gatt), options.connectTimeout ?? 20_000);
    return new MoonBoard(transport(gatt, characteristic, closed), options);
  } catch (error) {
    gatt.disconnect();
    if (error instanceof UnsupportedControllerError) throw error;
    throw new BoardConnectionError('cannot connect to the controller', { cause: error });
  }
}

async function choose(filters?: BluetoothLEScanFilter[]): Promise<BluetoothDevice> {
  if (!isSupported()) {
    throw new BluetoothUnavailableError('this browser does not offer Web Bluetooth');
  }
  try {
    return await navigator.bluetooth.requestDevice({
      // Unlike the rest of the protocol, these are case-sensitive.
      filters: filters ?? [{ namePrefix: 'MoonBoard' }, { namePrefix: 'Moonboard' }],
      optionalServices: [...CONTROLLERS.map(([service]) => service), PRO_SERVICE],
    });
  } catch (error) {
    if (!isNotFound(error)) throw error;
    throw new BoardNotFoundError('no device was chosen', { cause: error });
  }
}

async function open(gatt: BluetoothRemoteGATTServer): Promise<BluetoothRemoteGATTCharacteristic> {
  await gatt.connect();
  for (const [service, characteristic] of CONTROLLERS) {
    const found = await optional(gatt.getPrimaryService(service));
    if (found) return await found.getCharacteristic(characteristic);
  }
  if (await optional(gatt.getPrimaryService(PRO_SERVICE))) {
    throw new UnsupportedControllerError('the MoonBoard Pro protocol is not supported');
  }
  throw new UnsupportedControllerError('this device is not a known MoonBoard controller');
}

function transport(
  gatt: BluetoothRemoteGATTServer,
  characteristic: BluetoothRemoteGATTCharacteristic,
  closed: Promise<void>,
): Transport {
  return {
    closed,
    write: (chunk) =>
      characteristic.properties.writeWithoutResponse
        ? characteristic.writeValueWithoutResponse(chunk)
        : characteristic.writeValueWithResponse(chunk),
    disconnect: async () => gatt.disconnect(),
  };
}

async function optional<T>(promise: Promise<T>): Promise<T | undefined> {
  try {
    return await promise;
  } catch (error) {
    if (isNotFound(error)) return undefined;
    throw error;
  }
}

function isNotFound(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'NotFoundError';
}
