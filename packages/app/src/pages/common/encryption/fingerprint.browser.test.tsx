import * as React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

import { AddDeviceDialog } from '@busypeople/app/pages/common/encryption/add-device-dialog';
import { LinkPanel } from '@busypeople/app/pages/common/encryption/link-panel';
import E2EEContext, {
    type IE2EEValue,
} from '@busypeople/ui/hooks/e2ee/context';
import e2eeDefault from '@busypeople/ui/hooks/e2ee/default';

import { afterEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';

/** As `linkFingerprint` gives it: 12 digits in groups of 4. */
const FINGERPRINT = '9008 5210 7429';

/** An E2EE context whose links show {@link FINGERPRINT}. */
const e2ee: IE2EEValue = {
    ...e2eeDefault,
    readLink: () =>
        Promise.resolve({
            fingerprint: FINGERPRINT,
            send: () => Promise.resolve(),
        }),
    startLink: () =>
        Promise.resolve({
            cancel: () => undefined,
            code: 'link-code',
            done: new Promise<void>(() => undefined),
            expiresAt: '2999-01-01T00:00:00Z',
            fingerprint: FINGERPRINT,
        }),
    status: 'link',
};

let root: null | Root = null;
let host: HTMLElement | null = null;

async function render(node: React.ReactNode) {
    host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
    await act(async () => {
        root!.render(
            <E2EEContext.Provider value={e2ee}>{node}</E2EEContext.Provider>,
        );
        await Promise.resolve();
    });
}

/** The fingerprint shown, once it shows. */
const shown = () =>
    vi.waitFor(() => {
        const output = document.body.querySelector('output');
        if (!output) throw new Error('no fingerprint yet');
        return output.textContent;
    });

/** A button of the page, by its text. */
function button(text: string) {
    const found = [...document.body.querySelectorAll('button')].find(
        (b) => b.textContent === text,
    );
    if (!found) throw new Error(`no "${text}" button`);
    return found;
}

afterEach(() => {
    act(() => root?.unmount());
    host?.remove();
    root = null;
    host = null;
});

describe('LinkPanel', () => {
    it('shows the fingerprint as it is', async () => {
        await render(<LinkPanel />);
        await userEvent.click(button('Show a link code'));
        expect(await shown()).toBe(FINGERPRINT);
    });
});

describe('AddDeviceDialog', () => {
    it('shows the fingerprint as it is', async () => {
        await render(<AddDeviceDialog open onOpenChange={() => undefined} />);
        await userEvent.click(button('Paste the code'));
        const input = await vi.waitFor(() => {
            const found =
                document.body.querySelector<HTMLInputElement>(
                    'input[name="code"]',
                );
            if (!found) throw new Error('no code input');
            return found;
        });
        await userEvent.fill(input, 'link-code');
        await userEvent.click(button('Continue'));
        expect(await shown()).toBe(FINGERPRINT);
    });
});
