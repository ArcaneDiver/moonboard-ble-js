# moonboard-ble

[![npm](https://img.shields.io/npm/v/moonboard-ble)](https://www.npmjs.com/package/moonboard-ble)
[![CI](https://github.com/ArcaneDiver/moonboard-ble-js/actions/workflows/ci.yml/badge.svg)](https://github.com/ArcaneDiver/moonboard-ble-js/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](https://github.com/ArcaneDiver/moonboard-ble-js/blob/main/LICENSE)

Light up a MoonBoard LED system from the browser, over Bluetooth Low Energy.

```ts
import { end, move, start } from 'moonboard-ble';
import { connect } from 'moonboard-ble/web';

button.addEventListener('click', async () => {
  const board = await connect();
  await board.show([start('A5'), move('F9'), end('K18')]);
});
```

- **Works with the original controller.** No extra hardware between you and the wall.
- **Looks after the controller.** Too much traffic makes it drop the connection and stay
  unreachable until its power is removed. The library paces itself to avoid that.
- **Small and typed.** No runtime code besides its own, written in TypeScript.
- **Not only for browsers.** Bring your own Bluetooth library and use the same client in Node.js or
  React Native.
- **Follows a written specification**, the [MoonBoard LED protocol][spec], and passes all of its
  test vectors.

## Installation

```console
npm install moonboard-ble
```

The package contains ES modules only.

> [!NOTE]
> This is an early release. The protocol was measured on a real controller, but this library has so
> far been tested only against simulated ones, including one emulated in Chrome. If you try it on a
> wall, please [say how it went][issues].

### Browser support

Web Bluetooth works in Chrome, Edge and other Chromium browsers, on pages served over HTTPS or from
`localhost`. On Linux it may have to be enabled in `chrome://flags`. Safari and Firefox do not
support it. Call `isSupported()` to find out.

## Usage

### Connect

`connect` shows the browser's device chooser, so it has to be called in response to a user action
such as a click. For a MoonBoard Mini, pass the grid:

```ts
const board = await connect({ grid: 'mini' });
```

A DIY controller can have any name. Pass `filters` to find it:

```ts
const board = await connect({ filters: [{ name: 'My wall' }] });
```

### Show holds

Every call to `show` replaces what is on the wall. `clear` turns it off.

| Hold          | Colour |
| ------------- | ------ |
| `start('A5')` | Green  |
| `move('F9')`  | Blue   |
| `end('K18')`  | Red    |

These functions return plain objects, such as `{ position: 'A5', type: 'start' }`, which you can
also write yourself. Controllers with DIY firmware also understand the types `left`, `right`,
`match` and `foot`. Whether official ones do is not known.

### Animate

Call `show` in a loop. It waits when it needs to, so you cannot go too fast:

```ts
for (let row = 1; row <= 18; row++) {
  await board.show([...'ABCDEFGHIJK'].map((column) => move(`${column}${row}`)));
}
```

The controller takes about six frames per second of up to eleven or twelve holds. Larger frames are
followed by a pause of a second. If your controller can take more, which is likely with DIY
firmware, pass your own `pacing`, or `pacing: null` to remove the limits.

### Disconnect

```ts
await board.disconnect();
```

This does not clear the wall. `board.closed` is a promise that resolves when the connection ends,
for any reason:

```ts
board.closed.then(() => showConnectButton());
```

The library does not reconnect by itself. `MoonBoard` also supports `await using`.

### Handle errors

Every error derives from `MoonBoardError`.

| Error                        | Meaning                                                                                                                            |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `BluetoothUnavailableError`  | The browser does not offer Web Bluetooth                                                                                           |
| `BoardNotFoundError`         | The user did not choose a device, or there was none to choose                                                                      |
| `BoardConnectionError`       | The connection failed, was lost, or is not open. If the board was working a moment ago and cannot be reached, disconnect its power |
| `UnsupportedControllerError` | The device speaks another protocol, such as the MoonBoard Pro                                                                      |
| `ProtocolError`              | A hold or a flag is not valid                                                                                                      |

### Use another Bluetooth library

`MoonBoard` works on top of a small interface, `Transport`. Implement it to use the library outside
the browser:

```ts
import { MoonBoard, type Transport } from 'moonboard-ble';

const transport: Transport = {
  write: (chunk) => characteristic.write(chunk),
  disconnect: () => peripheral.disconnect(),
  closed: new Promise((resolve) => peripheral.once('disconnect', resolve)),
};
const board = new MoonBoard(transport);
```

Section 3 of the [specification][spec] lists the services and characteristics to look for. Always
disconnect before your program exits, or the controller can stay unreachable until its power is
removed.

### Use the protocol without Bluetooth

`encodeFrame`, `decodeFrame` and `splitFrame` are plain functions. They are useful for tests,
simulators and DIY controllers:

```ts
encodeFrame([start('A1'), end('K18')]); // 'l#S0,E197#'
decodeFrame('l#S0,E197#').holds[1]; // { position: 'K18', type: 'end' }
```

## Supported controllers

| Controller                   | Status                                                       |
| ---------------------------- | ------------------------------------------------------------ |
| Nordic UART, `MoonBoard A`   | Supported                                                    |
| RedBearLab, first generation | Implemented from public descriptions, not tested on hardware |
| MoonBoard Pro                | Not supported                                                |

## Documentation

- [API reference](https://arcanediver.github.io/moonboard-ble-js/)
- [Example page](https://github.com/ArcaneDiver/moonboard-ble-js/tree/main/examples)
- [Protocol specification][spec]
- [Changelog](https://github.com/ArcaneDiver/moonboard-ble-js/blob/main/CHANGELOG.md)

Writing a script or a service? There is a [Python version][python].

## Similar projects

[@boardsesh/moonboard-ble-protocol][boardsesh] is part of a family of packages that support several
brands of climbing boards. It does not include a Bluetooth connection, which you supply. Choose it if
MoonBoard is only one of the boards you need.

## Contributing

See [CONTRIBUTING.md](https://github.com/ArcaneDiver/moonboard-ble-js/blob/main/CONTRIBUTING.md).

## License

[MIT](https://github.com/ArcaneDiver/moonboard-ble-js/blob/main/LICENSE).

This is an independent project. It is not affiliated with or endorsed by Moon Climbing. MoonBoard is
a trademark of its owner.

[boardsesh]: https://www.npmjs.com/package/@boardsesh/moonboard-ble-protocol
[issues]: https://github.com/ArcaneDiver/moonboard-ble-js/issues
[python]: https://github.com/ArcaneDiver/moonboard-ble-python
[spec]: https://github.com/ArcaneDiver/moonboard-protocol
