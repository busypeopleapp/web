import { IDLE_AFTER, watchIdle } from '@busypeople/lib/realtime/idle';

import { afterEach, beforeEach, describe, it, vi } from 'vitest';

/** An app state driven by hand: `emit` an input, the app hidden or shown. */
function source(shown = true) {
    const listeners = new Map<string, Set<() => void>>();
    return {
        emit(event: 'activity' | 'hidden' | 'visible') {
            for (const listener of listeners.get(event) ?? []) listener();
        },
        listening: () =>
            [...listeners.values()].reduce((n, set) => n + set.size, 0),
        on(event: 'activity' | 'hidden' | 'visible', listener: () => void) {
            let set = listeners.get(event);
            if (!set) listeners.set(event, (set = new Set()));
            set.add(listener);
            return () => void set.delete(listener);
        },
        visible: () => shown,
    };
}

// Fake timers are global: these tests run one after the other.
describe('@busypeople/lib/realtime/idle', () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });
    afterEach(() => {
        vi.useRealTimers();
    });

    it('is idle once after 5 minutes without input', ({ expect }) => {
        const app = source();
        const changes: boolean[] = [];
        watchIdle(app, (idle) => changes.push(idle));
        vi.advanceTimersByTime(IDLE_AFTER - 1);
        expect(changes).toEqual([]);
        vi.advanceTimersByTime(1);
        expect(changes).toEqual([true]);
        vi.advanceTimersByTime(IDLE_AFTER * 3);
        expect(changes).toEqual([true]);
    });

    it('counts again from each input', ({ expect }) => {
        const app = source();
        const changes: boolean[] = [];
        watchIdle(app, (idle) => changes.push(idle));
        vi.advanceTimersByTime(IDLE_AFTER - 1000);
        app.emit('activity');
        vi.advanceTimersByTime(IDLE_AFTER - 1);
        expect(changes).toEqual([]);
        vi.advanceTimersByTime(1);
        expect(changes).toEqual([true]);
    });

    it('is back once at the first input', ({ expect }) => {
        const app = source();
        const changes: boolean[] = [];
        watchIdle(app, (idle) => changes.push(idle));
        vi.advanceTimersByTime(IDLE_AFTER);
        app.emit('activity');
        app.emit('activity');
        expect(changes).toEqual([true, false]);
        // And idle again after another 5 minutes.
        vi.advanceTimersByTime(IDLE_AFTER);
        expect(changes).toEqual([true, false, true]);
    });

    it('is idle when hidden 5 minutes, back when shown', ({ expect }) => {
        // Hidden, the app gets no input.
        const app = source();
        const changes: boolean[] = [];
        watchIdle(app, (idle) => changes.push(idle));
        vi.advanceTimersByTime(IDLE_AFTER);
        expect(changes).toEqual([true]);
        app.emit('visible');
        expect(changes).toEqual([true, false]);
        // Shown while active: nothing to say.
        app.emit('visible');
        expect(changes).toEqual([true, false]);
    });

    it('waits for the countdown when hidden, as a page', ({ expect }) => {
        const app = source();
        const changes: boolean[] = [];
        watchIdle(app, (idle) => changes.push(idle));
        vi.advanceTimersByTime(1000);
        app.emit('hidden');
        vi.advanceTimersByTime(IDLE_AFTER - 1001);
        expect(changes).toEqual([]);
        vi.advanceTimersByTime(1);
        expect(changes).toEqual([true]);
    });

    it('is idle at once when hidden, with whenHidden', ({ expect }) => {
        const app = source();
        const changes: boolean[] = [];
        watchIdle(app, (idle) => changes.push(idle), { whenHidden: true });
        app.emit('hidden');
        expect(changes).toEqual([true]);
        // No countdown runs meanwhile.
        expect(vi.getTimerCount()).toBe(0);
        app.emit('hidden');
        expect(changes).toEqual([true]);
        app.emit('visible');
        expect(changes).toEqual([true, false]);
        // Hidden again, then an input brings them back too.
        app.emit('hidden');
        app.emit('activity');
        expect(changes).toEqual([true, false, true, false]);
        // Shown, the countdown runs again.
        vi.advanceTimersByTime(IDLE_AFTER);
        expect(changes).toEqual([true, false, true, false, true]);
    });

    it('starts idle when made hidden, with whenHidden', ({ expect }) => {
        const app = source(false);
        const changes: boolean[] = [];
        watchIdle(app, (idle) => changes.push(idle), { whenHidden: true });
        expect(changes).toEqual([true]);
        expect(vi.getTimerCount()).toBe(0);
        app.emit('visible');
        expect(changes).toEqual([true, false]);
    });

    it('starts active when made hidden, as a page', ({ expect }) => {
        const app = source(false);
        const changes: boolean[] = [];
        watchIdle(app, (idle) => changes.push(idle));
        expect(changes).toEqual([]);
        vi.advanceTimersByTime(IDLE_AFTER);
        expect(changes).toEqual([true]);
    });

    it('stops', ({ expect }) => {
        const app = source();
        const changes: boolean[] = [];
        const stop = watchIdle(app, (idle) => changes.push(idle), {
            after: 1000,
            whenHidden: true,
        });
        stop();
        vi.advanceTimersByTime(5000);
        expect(changes).toEqual([]);
        expect(app.listening()).toBe(0);
    });
});
