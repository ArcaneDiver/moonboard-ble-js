/**
 * Copy the test vectors from a release of the protocol specification.
 *
 *     node scripts/update-vectors.ts v0.1.0
 */

import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const SOURCE = 'https://raw.githubusercontent.com/ArcaneDiver/moonboard-protocol';
const tag = process.argv[2];
if (!tag) throw new Error('usage: node scripts/update-vectors.ts vX.Y.Z');

for (const name of ['addressing', 'encoding', 'parsing', 'pacing']) {
  const response: Response = await fetch(`${SOURCE}/${tag}/vectors/${name}.json`);
  if (!response.ok) throw new Error(`${response.url}: ${response.status}`);
  const text: string = await response.text();
  const { spec_version: version } = JSON.parse(text) as { spec_version: string };
  if (tag !== `v${version}`) throw new Error(`${name}.json is from version ${version}, not ${tag}`);
  await writeFile(join(import.meta.dirname, '../test/vectors', `${name}.json`), text);
  console.log(`updated ${name}.json`);
}
