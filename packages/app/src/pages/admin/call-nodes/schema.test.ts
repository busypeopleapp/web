import {
    callNodeFormSchema,
    type CallNodeFormValues,
    callNodeFormValues,
    changesAddress,
    readTurnUrls,
    toCallNodePatchInput,
    toCallNodePostInput,
} from '@busypeople/app/pages/admin/call-nodes/schema';
import type { CallnodesNodeOutput } from '@busypeople/server/client/api';

import { describe, it } from 'vitest';

const schema = callNodeFormSchema({ turnUrls: 'turn!', url: 'url!' });

const sfu: CallNodeFormValues = {
    capacity: 100,
    draining: false,
    kind: 'sfu',
    name: 'sfu-1',
    region: '',
    turn_urls: '',
    url: 'wss://sfu-1.example.com',
};
const turn: CallNodeFormValues = {
    ...sfu,
    kind: 'turn',
    name: 'turn-1',
    turn_urls: 'turn:a.example.com:3478\nturns:a.example.com',
    url: '',
};
const node = {
    capacity: 100,
    kind: 'sfu',
    name: 'sfu-1',
    region: 'fr',
    turn_urls: null,
    url: 'wss://sfu-1.example.com',
} as unknown as CallnodesNodeOutput;

const wrongFields = (values: CallNodeFormValues) =>
    schema.safeParse(values).error?.issues.map((i) => i.path[0]) ?? [];

describe.concurrent('call node form', () => {
    it.concurrent('takes an SFU and a TURN node', ({ expect }) => {
        expect(wrongFields(sfu)).toEqual([]);
        expect(wrongFields(turn)).toEqual([]);
    });

    it.concurrent('asks for what its kind needs', ({ expect }) => {
        expect(wrongFields(callNodeFormValues())).toEqual([
            'name',
            'capacity',
            'url',
        ]);
        expect(wrongFields({ ...turn, turn_urls: ' ' })).toEqual(['turn_urls']);
    });

    it.concurrent('refuses wrong addresses', ({ expect }) => {
        for (const url of [
            'https://sfu.example.com',
            'wss://',
            'wss://me:secret@sfu.example.com',
            'wss://sfu.example.com#here',
        ]) {
            expect(wrongFields({ ...sfu, url })).toEqual(['url']);
        }
        for (const turn_urls of [
            'stun:a.example.com',
            'turn://a.example.com',
            Array(9).fill('turn:a.example.com').join('\n'),
        ]) {
            expect(wrongFields({ ...turn, turn_urls })).toEqual(['turn_urls']);
        }
    });

    it.concurrent('refuses a capacity out of bounds', ({ expect }) => {
        expect(wrongFields({ ...sfu, capacity: 0 })).toEqual(['capacity']);
        expect(wrongFields({ ...sfu, capacity: 100_001 })).toEqual([
            'capacity',
        ]);
    });

    it.concurrent('reads one address a line', ({ expect }) => {
        expect(readTurnUrls(' turn:a\n\nturn:b, turn:c ')).toEqual([
            'turn:a',
            'turn:b',
            'turn:c',
        ]);
    });

    it.concurrent('sends only what the kind has', ({ expect }) => {
        expect(
            toCallNodePostInput({ ...sfu, name: ' sfu-1 ', turn_urls: 'x' }),
        ).toEqual({
            capacity: 100,
            kind: 'sfu',
            name: 'sfu-1',
            url: 'wss://sfu-1.example.com',
        });
        expect(
            toCallNodePostInput({ ...turn, draining: true, region: 'fr' }),
        ).toEqual({
            capacity: 100,
            kind: 'turn',
            name: 'turn-1',
            region: 'fr',
            state: 'draining',
            turn_urls: ['turn:a.example.com:3478', 'turns:a.example.com'],
        });
    });

    it.concurrent('sends only what changed', ({ expect }) => {
        const values = callNodeFormValues(node);
        expect(changesAddress(values, node)).toBe(false);
        expect(toCallNodePatchInput(values, node)).toEqual({});
        expect(
            toCallNodePatchInput(
                { ...values, capacity: 50, region: '', url: 'wss://b' },
                node,
            ),
        ).toEqual({ capacity: 50, region: '', url: 'wss://b' });
    });
});
