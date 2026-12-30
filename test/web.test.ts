import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BluetoothUnavailableError,
  BoardConnectionError,
  BoardNotFoundError,
  UnsupportedControllerError,
} from '../src/index.ts';
import { connect, isSupported } from '../src/web.ts';

const NORDIC = '6e400001-b5a3-f393-e0a9-e50e24dcca9e';
const REDBEARLAB = '713d0000-503e-4c75-ba94-3148f18d941e';
const PRO = '7a112233-4455-6677-8899-aabbccddee01';
const notFound = () => new DOMException('no', 'NotFoundError');

class FakeDevice extends EventTarget {
  writes: [mode: string, data: string][] = [];
  connects: () => Promise<void> = async () => {};
  disconnects = 0;
  readonly services: Record<string, { writeWithoutResponse: boolean }>;

  constructor(services: Record<string, { writeWithoutResponse: boolean }>) {
    super();
    this.services = services;
  }

  readonly gatt = {
    connect: () => this.connects(),
    disconnect: () => {
      this.disconnects += 1;
      this.dispatchEvent(new Event('gattserverdisconnected'));
    },
    getPrimaryService: async (uuid: string) => {
      const properties = this.services[uuid];
      if (!properties) throw notFound();
      const write = (mode: string) => async (data: Uint8Array) => {
        this.writes.push([mode, new TextDecoder().decode(data)]);
      };
      return {
        getCharacteristic: async () => ({
          properties,
          writeValueWithoutResponse: write('without response'),
          writeValueWithResponse: write('with response'),
        }),
      };
    },
  };
}

const requestDevice = vi.fn<(options: RequestDeviceOptions) => Promise<BluetoothDevice>>();

function choose(device: FakeDevice): FakeDevice {
  requestDevice.mockResolvedValue(device as unknown as BluetoothDevice);
  return device;
}

beforeEach(() => {
  requestDevice.mockReset();
  vi.stubGlobal('navigator', { bluetooth: { requestDevice } });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('choosing a device', () => {
  it('offers MoonBoards', async () => {
    choose(new FakeDevice({ [NORDIC]: { writeWithoutResponse: true } }));
    await connect();
    expect(requestDevice).toHaveBeenCalledWith({
      filters: [{ namePrefix: 'MoonBoard' }, { namePrefix: 'Moonboard' }],
      optionalServices: [NORDIC, REDBEARLAB, PRO],
    });
  });

  it('accepts other filters', async () => {
    choose(new FakeDevice({ [NORDIC]: { writeWithoutResponse: true } }));
    const filters = [{ name: 'My wall' }];
    await connect({ filters });
    expect(requestDevice.mock.lastCall?.[0]).toMatchObject({ filters });
  });

  it('accepts a device that was already chosen', async () => {
    const device = new FakeDevice({ [NORDIC]: { writeWithoutResponse: true } });
    const board = await connect({ device: device as unknown as BluetoothDevice });
    expect(board.connected).toBe(true);
    expect(requestDevice).not.toHaveBeenCalled();
  });

  it('reports that nothing was chosen', async () => {
    requestDevice.mockRejectedValue(notFound());
    await expect(connect()).rejects.toThrow(BoardNotFoundError);
  });

  it('does not hide other errors', async () => {
    const error = new DOMException('needs a click', 'SecurityError');
    requestDevice.mockRejectedValue(error);
    await expect(connect()).rejects.toBe(error);
  });

  it.each([{}, undefined])('needs Web Bluetooth', async (navigator) => {
    vi.stubGlobal('navigator', navigator);
    expect(isSupported()).toBe(false);
    await expect(connect()).rejects.toThrow(BluetoothUnavailableError);
  });
});

describe('connecting', () => {
  it('prefers Nordic UART', async () => {
    const device = choose(
      new FakeDevice({
        [REDBEARLAB]: { writeWithoutResponse: false },
        [NORDIC]: { writeWithoutResponse: true },
      }),
    );
    await (await connect()).clear();
    expect(device.writes).toEqual([['without response', 'l##']]);
  });

  it('waits for a response when the controller needs it', async () => {
    const device = choose(new FakeDevice({ [REDBEARLAB]: { writeWithoutResponse: false } }));
    await (await connect()).clear();
    expect(device.writes).toEqual([['with response', 'l##']]);
  });

  it.each([
    ['Pro', { [PRO]: { writeWithoutResponse: true } }],
    ['not a known', {}],
  ])('rejects a controller that is %s', async (message, services) => {
    const device = choose(new FakeDevice(services));
    const failure = connect();
    await expect(failure).rejects.toThrow(UnsupportedControllerError);
    await expect(failure).rejects.toThrow(message);
    expect(device.disconnects).toBe(1);
  });

  it('reports a failure', async () => {
    const device = choose(new FakeDevice({}));
    device.connects = () => Promise.reject(new DOMException('no', 'NetworkError'));
    await expect(connect()).rejects.toThrow(BoardConnectionError);
    expect(device.disconnects).toBe(1);
  });

  it('reports a failure while looking for services', async () => {
    const device = choose(new FakeDevice({}));
    device.gatt.getPrimaryService = () => Promise.reject(new DOMException('no', 'NetworkError'));
    await expect(connect()).rejects.toThrow(BoardConnectionError);
  });

  it('gives up on a device that does not answer', async () => {
    vi.useFakeTimers();
    const device = choose(new FakeDevice({}));
    device.connects = () => new Promise(() => {});
    const failure = expect(connect({ connectTimeout: 100 })).rejects.toThrow(BoardConnectionError);
    await vi.advanceTimersByTimeAsync(100);
    await failure;
    expect(device.disconnects).toBe(1);
  });

  it('needs access to GATT', async () => {
    requestDevice.mockResolvedValue({} as BluetoothDevice);
    await expect(connect()).rejects.toThrow(BoardConnectionError);
  });
});

describe('disconnecting', () => {
  it('closes the connection', async () => {
    const device = choose(new FakeDevice({ [NORDIC]: { writeWithoutResponse: true } }));
    const board = await connect();
    await board.disconnect();
    await board.closed;
    expect(device.disconnects).toBe(1);
  });

  it('notices a lost link', async () => {
    const device = choose(new FakeDevice({ [NORDIC]: { writeWithoutResponse: true } }));
    const board = await connect();
    device.dispatchEvent(new Event('gattserverdisconnected'));
    await board.closed;
    expect(board.connected).toBe(false);
  });
});
