import {
    checkVector,
    readVectorFile,
} from '@busypeople/lib/e2ee/vectors/check';
import type { Vector } from '@busypeople/lib/e2ee/vectors/format';
import { generateVectors } from '@busypeople/lib/e2ee/vectors/generate';

import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/** A vector file next to this one; null when it isn't there. */
function vectorsOf(name: string): null | Vector[] {
    const file = path.join(import.meta.dirname, name);
    if (!existsSync(file)) return null;
    return readVectorFile(readFileSync(file, 'utf8')).vectors;
}

/** Every kind a vector file must cover. */
const KINDS = [
    'backup_chunk',
    'commit',
    'credential',
    'key_package',
    'link_payload',
    'safety_code',
    'sealed_file',
    'sealed_message',
    'welcome',
];

const web = vectorsOf('web.json');
const go = vectorsOf('go.json');

describe('web.json, made by this code', () => {
    it('is there, with every kind', () => {
        expect(web).not.toBeNull();
        expect([...new Set(web!.map((v) => v.kind))].sort()).toEqual(KINDS);
    });

    // Still opened by the code as it is now: the format didn't drift.
    it.each(web ?? [])('$name', { timeout: 30_000 }, async (vector) => {
        await checkVector(vector);
    });
});

// The server's (pkg/e2ee), copied in by hand: see README.md.
describe.skipIf(!go)('go.json, made by the server', () => {
    it('has every kind', () => {
        expect([...new Set(go!.map((v) => v.kind))].sort()).toEqual(KINDS);
    });

    it.each(go ?? [])('$name', { timeout: 30_000 }, async (vector) => {
        await checkVector(vector);
    });
});

describe('generateVectors', () => {
    // What the generator makes now passes the checks, every kind.
    it('makes vectors the checks pass', { timeout: 60_000 }, async () => {
        const file = await generateVectors('test');
        expect(file.generator).toBe('web@test');
        expect([...new Set(file.vectors.map((v) => v.kind))].sort()).toEqual(
            KINDS,
        );
        for (const vector of file.vectors) await checkVector(vector);
    });
});
