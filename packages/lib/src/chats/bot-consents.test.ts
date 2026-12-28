import {
    BotConsents,
    type ConsentAnswer,
    type CutReply,
    type IBotConsent,
} from '@busypeople/lib/chats/bot-consents';
import type { CallsrestConsentOutput as Consent } from '@busypeople/server/client/api';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const consent = (
    answer: ConsentAnswer | null,
    number: number,
    heard: string[] = [],
): Consent => ({
    answer,
    answer_number: number,
    bot: 'b1',
    heard: heard.map((user) => ({ external: false, user })),
    privacy_url: { locale: 'en_US', url: 'https://bot.example.com/privacy' },
    reason: { locale: 'en_US', text: 'I write the minutes.' },
});

/** A promise settled from outside. */
function deferred<T>() {
    let resolve!: (value: T) => void;
    let reject!: (error: unknown) => void;
    const promise = new Promise<T>((ok, ko) => {
        resolve = ok;
        reject = ko;
    });
    return { promise, reject, resolve };
}

function setUp() {
    const answer = vi.fn<(b: string, a: ConsentAnswer) => Promise<Consent>>();
    const cut = vi.fn<(b: string, n: number) => null | Promise<CutReply>>();
    const readAgain = vi.fn();
    let shown: IBotConsent[] = [];
    const consents = new BotConsents({
        answer,
        cut,
        isGone: (err) => err === 'gone',
        onChange: (list) => {
            shown = list;
        },
        readAgain,
    });
    const now = () => shown.map((c) => `${c.answer} ${c.progress}`).join();
    return { answer, consents, cut, now, readAgain, shown: () => shown };
}

const tick = (ms = 0) => vi.advanceTimersByTimeAsync(ms);

describe('@busypeople/lib/chats/bot-consents', () => {
    beforeEach(() => void vi.useFakeTimers());
    afterEach(() => void vi.useRealTimers());

    it('accepts once the API has recorded it', async () => {
        const { answer, consents, cut, now } = setUp();
        consents.connected(true);
        consents.read([consent(null, 0)]);
        expect(now()).toBe('null settled');
        const reply = deferred<Consent>();
        answer.mockReturnValue(reply.promise);
        consents.accept('b1');
        expect(now()).toBe('null accepting');
        reply.resolve(consent('accepted', 1));
        await tick();
        expect(now()).toBe('accepted settled');
        expect(cut).not.toHaveBeenCalled();
    });

    it('never repeats an acceptance by itself', async () => {
        const { answer, consents, now, readAgain } = setUp();
        consents.read([consent(null, 0)]);
        answer.mockRejectedValue('down');
        consents.accept('b1');
        await tick(120_000);
        expect(answer).toHaveBeenCalledTimes(1);
        expect(now()).toBe('null accept_failed');
        expect(readAgain).toHaveBeenCalled();
    });

    it('stops the audio while the API is down, then records it', async () => {
        const { answer, consents, cut, now } = setUp();
        consents.connected(true);
        consents.read([consent('accepted', 3)]);
        answer.mockRejectedValue('down');
        cut.mockResolvedValue(5);
        consents.refuse('b1');
        expect(now()).toBe('refused stopping');
        await tick();
        expect(cut).toHaveBeenCalledWith('b1', 3);
        expect(now()).toBe('refused stopped');
        await tick(1_000);
        expect(answer).toHaveBeenCalledTimes(2);
        answer.mockResolvedValue(consent('refused', 6));
        await tick(60_000);
        expect(answer).toHaveBeenCalledTimes(3);
        expect(now()).toBe('refused stopped');
    });

    it('says when neither way works, and keeps trying', async () => {
        const { answer, consents, cut, now } = setUp();
        consents.connected(true);
        consents.read([consent('accepted', 1)]);
        answer.mockRejectedValue('down');
        cut.mockReturnValue(new Promise(() => undefined));
        consents.refuse('b1');
        await tick(3_100);
        expect(now()).toBe('refused stopping');
        await tick(6_000);
        expect(now()).toBe('refused stop_failed');
        cut.mockResolvedValue(1);
        await tick(3_000);
        expect(now()).toBe('refused stopped');
    });

    it('counts on the API alone with an older media server', async () => {
        const { answer, consents, cut, now } = setUp();
        consents.connected(false);
        consents.read([consent('accepted', 1)]);
        answer.mockRejectedValueOnce('down');
        answer.mockResolvedValue(consent('refused', 2));
        consents.refuse('b1');
        await tick();
        expect(now()).toBe('refused stop_failed');
        await tick(1_000);
        expect(now()).toBe('refused stopped');
        expect(cut).not.toHaveBeenCalled();
    });

    it('does not take a recorded refusal for a cut in the room', async () => {
        const { answer, consents, cut, now } = setUp();
        consents.connected(true);
        consents.read([consent('accepted', 1)]);
        answer.mockResolvedValue(consent('refused', 2));
        cut.mockReturnValue(new Promise(() => undefined));
        consents.refuse('b1');
        await tick();
        expect(now()).toBe('refused stopping');
    });

    it('takes a bot out of the room for a stop', async () => {
        const { answer, consents, cut, now } = setUp();
        consents.connected(true);
        consents.read([consent('accepted', 1)]);
        answer.mockRejectedValue('down');
        cut.mockResolvedValue('unknown_bot');
        consents.refuse('b1');
        await tick();
        expect(now()).toBe('refused stopped');
    });

    it('cuts again an acceptance that comes back late', async () => {
        const { answer, consents, cut, now } = setUp();
        consents.connected(true);
        consents.read([consent(null, 0)]);
        const accepted = deferred<Consent>();
        answer.mockReturnValueOnce(accepted.promise);
        answer.mockResolvedValueOnce(consent('refused', 2));
        cut.mockImplementation((_bot, n) => Promise.resolve(n));
        consents.accept('b1');
        consents.refuse('b1');
        await tick();
        expect(cut.mock.calls).toEqual([['b1', 0]]);
        // One answer at a time.
        expect(answer).toHaveBeenCalledTimes(1);
        accepted.resolve(consent('accepted', 1));
        await tick();
        expect(cut.mock.calls).toEqual([
            ['b1', 0],
            ['b1', 1],
        ]);
        expect(answer.mock.calls.map((c) => c[1])).toEqual([
            'accepted',
            'refused',
        ]);
        expect(now()).toBe('refused stopped');
    });

    it('records a refusal before the acceptance after it', async () => {
        const { answer, consents, now } = setUp();
        consents.read([consent('accepted', 1)]);
        const refused = deferred<Consent>();
        answer.mockReturnValueOnce(refused.promise);
        answer.mockResolvedValueOnce(consent('accepted', 3));
        consents.refuse('b1');
        consents.accept('b1');
        expect(now()).toBe('refused accepting');
        expect(answer).toHaveBeenCalledTimes(1);
        refused.resolve(consent('refused', 2));
        await tick(60_000);
        expect(answer.mock.calls.map((c) => c[1])).toEqual([
            'refused',
            'accepted',
        ]);
        expect(now()).toBe('accepted settled');
    });

    it('stays refused when the API takes nothing', async () => {
        const { answer, consents, cut, now } = setUp();
        consents.connected(true);
        consents.read([consent('accepted', 1)]);
        answer.mockRejectedValue('down');
        cut.mockResolvedValue(1);
        consents.refuse('b1');
        await tick();
        consents.accept('b1');
        await tick();
        expect(now()).toBe('refused accept_failed');
        expect(answer.mock.calls.every((c) => c[1] === 'refused')).toBe(true);
    });

    it('keeps showing refused until the API knows', async () => {
        const { answer, consents, cut, now, shown } = setUp();
        consents.connected(true);
        consents.read([consent('accepted', 1)]);
        answer.mockRejectedValue('down');
        cut.mockResolvedValue(1);
        consents.refuse('b1');
        await tick();
        consents.read([consent('accepted', 1, ['ada'])]);
        expect(now()).toBe('refused stopped');
        expect(shown()[0].heard).toHaveLength(1);
        // Recorded by the media server: nothing more to repeat.
        consents.read([consent('refused', 2)]);
        answer.mockClear();
        await tick(60_000);
        expect(answer).not.toHaveBeenCalled();
        // Then accepted on another device.
        consents.read([consent('accepted', 3)]);
        expect(now()).toBe('accepted settled');
    });

    it('ignores a read older than the answer', async () => {
        const { answer, consents, now } = setUp();
        consents.read([consent(null, 0)]);
        answer.mockResolvedValue(consent('accepted', 1));
        consents.accept('b1');
        await tick();
        consents.read([consent(null, 0)]);
        expect(now()).toBe('accepted settled');
    });

    it('tells the media server again after coming back', async () => {
        const { answer, consents, cut, now } = setUp();
        consents.connected(true);
        consents.read([consent('accepted', 1)]);
        answer.mockRejectedValue('down');
        cut.mockResolvedValue(1);
        consents.refuse('b1');
        await tick();
        consents.disconnected();
        consents.connected(true);
        expect(now()).toBe('refused stopping');
        await tick();
        expect(cut).toHaveBeenCalledTimes(2);
        expect(now()).toBe('refused stopped');
    });

    it('drops the question of a bot that left', async () => {
        const { answer, consents, readAgain, shown } = setUp();
        consents.read([consent(null, 0)]);
        answer.mockRejectedValue('gone');
        consents.refuse('b1');
        await tick(60_000);
        expect(answer).toHaveBeenCalledTimes(1);
        expect(shown()).toEqual([]);
        expect(readAgain).toHaveBeenCalled();
        consents.read([consent(null, 0)]);
        consents.read([]);
        expect(shown()).toEqual([]);
    });

    it('goes on recording a refusal once out of the call', async () => {
        const { answer, consents } = setUp();
        consents.read([consent('accepted', 1)]);
        answer.mockRejectedValue('down');
        consents.refuse('b1');
        await tick();
        consents.leave();
        answer.mockResolvedValue(consent('refused', 2));
        await tick(60_000);
        expect(answer).toHaveBeenCalledTimes(2);
        // Not for ever.
        consents.comeBack();
        consents.read([consent('accepted', 3)]);
        answer.mockReset().mockRejectedValue('down');
        consents.refuse('b1');
        await tick();
        consents.leave();
        await tick(3_600_000);
        expect(answer.mock.calls.length).toBeLessThan(25);
    });
});
