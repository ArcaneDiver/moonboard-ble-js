// Compiled and run against the packed library by scripts/test-package.ts.

import { encodeFrame, end, type Hold, MoonBoard, start, type Transport } from 'moonboard-ble';
import { connect, isSupported } from 'moonboard-ble/web';

const holds: Hold[] = [start('A1'), end('K18')];
if (encodeFrame(holds) !== 'l#S0,E197#') throw new Error('wrong frame');
if (isSupported()) throw new Error('Node.js does not have Web Bluetooth');

let sent = '';
const transport: Transport = {
  write: async (chunk) => {
    sent += new TextDecoder().decode(chunk);
  },
  disconnect: async () => {},
  closed: new Promise(() => {}),
};
const board = new MoonBoard(transport);
await board.show(holds);
await board.disconnect();
if (sent !== 'l#S0,E197#') throw new Error('wrong data');

export async function onClick(): Promise<void> {
  const mini = await connect({ grid: 'mini', filters: [{ name: 'My wall' }] });
  await mini.clear();
}
