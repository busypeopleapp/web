import { checkVector } from '@busypeople/lib/e2ee/vectors/check';
import { generateVectors } from '@busypeople/lib/e2ee/vectors/generate';

import { writeFileSync } from 'node:fs';
import path from 'node:path';

/**
 * Writes `web.json` next to this file: new vectors made by this code,
 * each checked before it is written. Run with
 * `pnpm --filter @busypeople/lib e2ee-vectors`, then copy the file into
 * the server (see `README.md`).
 */
const version = process.env.BUSYPEOPLE_VERSION || 'dev';
const file = await generateVectors(version);
for (const vector of file.vectors) await checkVector(vector);
const out = path.join(import.meta.dirname, 'web.json');
writeFileSync(out, `${JSON.stringify(file, null, 2)}\n`);
process.stdout.write(`${file.vectors.length} vectors written to ${out}\n`);
