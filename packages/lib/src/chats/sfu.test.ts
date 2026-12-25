import {
    layerFor,
    participantKey,
    readSource,
    readStreamId,
    readTrackId,
    screenKey,
    sfuBackoff,
    sfuCloseAction,
    tokenRetryWait,
} from '@busypeople/lib/chats/sfu';

import { describe, it } from 'vitest';

describe.concurrent('@busypeople/lib/chats/sfu', () => {
    it.concurrent('names devices and reads them back', ({ expect }) => {
        expect(participantKey('u1', 'tab-1')).toBe('u1/tab-1');
        expect(readStreamId('u1/tab-1')).toEqual({
            device: 'tab-1',
            user: 'u1',
        });
        expect(readStreamId('nodevice')).toBeNull();
        expect(readStreamId('/x')).toBeNull();
        expect(screenKey('u1/tab-1')).toBe('u1/tab-1#screen');
        expect(readStreamId(undefined)).toBeNull();
    });

    it.concurrent('reads a track source, from its id or kind', ({ expect }) => {
        expect(readSource('screen', 'video')).toBe('screen');
        expect(readSource('{random}', 'audio')).toBe('audio');
        expect(readSource('{random}', 'video')).toBe('video');
    });

    it.concurrent('reads the track id of a media section', ({ expect }) => {
        const sdp = [
            'v=0',
            'a=msid-semantic: WMS *',
            'm=video 9 UDP/TLS/RTP/SAVPF 96',
            'a=mid:1',
            'a=msid:u1/tab-1 screen',
            'm=video 9 UDP/TLS/RTP/SAVPF 96',
            'a=mid:10',
            'a=msid:u1/tab-1 video',
            'm=video 9 UDP/TLS/RTP/SAVPF 96',
            'a=mid:2',
            'a=inactive',
            '',
        ].join('\r\n');
        expect(readTrackId(sdp, '1')).toBe('screen');
        expect(readTrackId(sdp, '10')).toBe('video');
        expect(readTrackId(sdp, '2')).toBeUndefined();
        expect(readTrackId(sdp, '3')).toBeUndefined();
        expect(readTrackId(sdp, null)).toBeUndefined();
        expect(readTrackId(undefined, '1')).toBeUndefined();
    });

    it.concurrent('knows what a close code means', ({ expect }) => {
        expect(sfuCloseAction(1000)).toBe('done');
        expect(sfuCloseAction(1001)).toBe('reconnect');
        expect(sfuCloseAction(1006)).toBe('reconnect');
        expect(sfuCloseAction(1011)).toBe('reconnect');
        expect(sfuCloseAction(4408)).toBe('reconnect');
        expect(sfuCloseAction(4400)).toBe('bug');
        expect(sfuCloseAction(4401)).toBe('token');
        expect(sfuCloseAction(4403)).toBe('revoked');
        expect(sfuCloseAction(4409)).toBe('replaced');
        expect(sfuCloseAction(4410)).toBe('ended');
        expect(sfuCloseAction(4413)).toBe('full');
    });

    it.concurrent('backs off, within the grace time', ({ expect }) => {
        expect([0, 1, 2, 3, 4].map(sfuBackoff)).toEqual([
            500, 1000, 2000, 4000, 4000,
        ]);
    });

    it.concurrent('asks for a token again, then gives up', ({ expect }) => {
        expect([1, 2, 3, 4, 5, 6].map(tokenRetryWait)).toEqual([
            0,
            500,
            1000,
            2000,
            4000,
            null,
        ]);
    });

    it.concurrent('asks quality by tile', ({ expect }) => {
        expect(layerFor(true, false)).toBe('high');
        expect(layerFor(false, true)).toBe('low');
        expect(layerFor(false, false)).toBe('medium');
    });
});
