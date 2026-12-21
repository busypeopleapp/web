import * as React from 'react';

import { IncomingCall } from '@busypeople/ui/components/incoming-call';
import I18NProvider from '@busypeople/ui/hooks/i18n/provider';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import WorkHoursContext from '@busypeople/ui/hooks/work-hours/context';
import workHoursDefault from '@busypeople/ui/hooks/work-hours/default';
import WorkspaceContext from '@busypeople/ui/hooks/workspace/context';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

const meta: Meta<typeof IncomingCall> = {
    args: {
        caller: (
            <div
                style={{
                    alignItems: 'center',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                    maxWidth: '100%',
                }}
            >
                <span>🙂</span>
                <span
                    style={{
                        display: 'block',
                        maxWidth: '100%',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                    }}
                >
                    a.very.long.address.of.someone@a-long-company-name.example
                </span>
            </div>
        ),
        chatName: 'Alice',
        onAnswer: fn(),
        onDecline: fn(),
        onDismiss: fn(),
        open: true,
    },
    component: IncomingCall,
    title: 'UI/IncomingCall',
};

export default meta;
type Story = StoryObj<typeof IncomingCall>;

/** Nothing wider than the dialog, and every label whole. */
async function expectFits(body: HTMLElement) {
    const dialog = body.querySelector<HTMLElement>(
        '[data-slot="dialog-content"]',
    )!;
    await waitFor(() =>
        expect(dialog.scrollWidth).toBeLessThanOrEqual(dialog.clientWidth),
    );
    for (const button of dialog.querySelectorAll<HTMLElement>('button')) {
        await expect(button.scrollWidth).toBeLessThanOrEqual(
            button.clientWidth + 1,
        );
    }
    const caller = dialog.querySelector<HTMLElement>(
        '[data-slot="incoming-call-caller"]',
    )!;
    await expect(caller.scrollWidth).toBeLessThanOrEqual(caller.clientWidth);
}

/** A video call: everything fits; answered with video. */
export const Video: Story = {
    args: { video: true },
    play: async ({ args, canvasElement }) => {
        const body = canvasElement.ownerDocument.body;
        const dialog = within(body);
        await expect(
            await dialog.findByText('Incoming video call'),
        ).toBeInTheDocument();
        await expectFits(body);
        // No workspace given: none said.
        await expect(
            body.querySelector('[data-slot="incoming-call-workspace"]'),
        ).toBeNull();
        await userEvent.click(
            dialog.getByRole('button', { name: 'Answer with video' }),
        );
        await expect(args.onAnswer).toHaveBeenCalledWith('video');
    },
};

/** Outside working hours: only Decline, and why. */
export const AnswerBlocked: Story = {
    args: { video: true },
    decorators: [
        (Story) => (
            <WorkHoursContext.Provider
                value={{
                    ...workHoursDefault,
                    restricted: { ...workHoursDefault.restricted, calls: true },
                }}
            >
                <Story />
            </WorkHoursContext.Provider>
        ),
    ],
    play: async ({ args, canvasElement }) => {
        const dialog = within(canvasElement.ownerDocument.body);
        await expect(
            await dialog.findByText(
                'Outside working hours: calls are unavailable.',
            ),
        ).toBeInTheDocument();
        await expect(
            dialog.queryByRole('button', { name: /^Answer/ }),
        ).toBeNull();
        await userEvent.click(dialog.getByRole('button', { name: 'Decline' }));
        await expect(args.onDecline).toHaveBeenCalled();
    },
};

/** An audio call: two actions, which fit; declined. */
export const Audio: Story = {
    args: { video: false },
    play: async ({ args, canvasElement }) => {
        const body = canvasElement.ownerDocument.body;
        const dialog = within(body);
        await expect(
            await dialog.findByText('Incoming call'),
        ).toBeInTheDocument();
        await expect(
            dialog.queryByRole('button', { name: 'Answer with video' }),
        ).toBeNull();
        await expectFits(body);
        await userEvent.click(dialog.getByRole('button', { name: 'Decline' }));
        await expect(args.onDecline).toHaveBeenCalled();
    },
};

/** The window shows several workspaces: the call's is said, and read. */
export const WithWorkspace: Story = {
    args: { video: true, workspaceName: 'Acme' },
    play: async ({ canvasElement }) => {
        const body = canvasElement.ownerDocument.body;
        const dialog = within(body);
        const named = await waitFor(() => {
            const el = body.querySelector<HTMLElement>(
                '[data-slot="incoming-call-workspace"]',
            );
            if (!el) throw new Error('no workspace said');
            return el;
        });
        await expect(named).toHaveTextContent('Acme');
        await expect(named).toHaveAttribute('title', 'Acme');
        // Read as a sentence, with the chat's name.
        await expect(dialog.getByRole('dialog')).toHaveAccessibleDescription(
            'In the workspace Acme Alice',
        );
        await expectFits(body);
    },
};

const LONG_WORKSPACE =
    'The International Association of Very Long Workspace Names and Friends';

/**
 * A long workspace name, at the dialog's narrowest: one line, cut, whole
 * in its tooltip; the actions on their row as without it, all inside.
 */
export const LongWorkspaceNarrow: Story = {
    args: { video: false, workspaceName: LONG_WORKSPACE },
    play: async ({ canvasElement }) => {
        const body = canvasElement.ownerDocument.body;
        const dialog = await waitFor(() => {
            const el = body.querySelector<HTMLElement>(
                '[data-slot="dialog-content"]',
            );
            if (!el) throw new Error('no dialog');
            return el;
        });
        // The narrowest it gets (its min-width).
        dialog.style.width = '320px';
        dialog.style.minWidth = '320px';
        dialog.style.maxWidth = '320px';

        const named = dialog.querySelector<HTMLElement>(
            '[data-slot="incoming-call-workspace"]',
        )!;
        await expect(named).toHaveAttribute('title', LONG_WORKSPACE);
        // One line, cut with an ellipsis.
        const lineHeight = parseFloat(getComputedStyle(named).lineHeight);
        await waitFor(() =>
            expect(named.scrollWidth).toBeGreaterThan(named.clientWidth),
        );
        await expect(named.getBoundingClientRect().height).toBeLessThan(
            lineHeight * 1.5,
        );
        await expect(getComputedStyle(named).textOverflow).toBe('ellipsis');

        // The actions: on one row (as without a workspace), whole, inside.
        await expectFits(body);
        const answer = within(dialog).getByRole('button', { name: 'Answer' });
        const decline = within(dialog).getByRole('button', {
            name: 'Decline',
        });
        await waitFor(() =>
            expect(answer.getBoundingClientRect().top).toBe(
                decline.getBoundingClientRect().top,
            ),
        );
        const box = dialog.getBoundingClientRect();
        for (const button of [answer, decline]) {
            const r = button.getBoundingClientRect();
            await expect(r.left).toBeGreaterThanOrEqual(box.left);
            await expect(r.right).toBeLessThanOrEqual(box.right);
        }
    },
};

/** Switches the stories below to French. */
function InFrench({ children }: React.PropsWithChildren) {
    const { setLocale } = useI18N();
    React.useEffect(() => {
        setLocale('fr_FR');
    }, [setLocale]);
    return children;
}

/** In French, longer labels: still whole, nothing wider than the dialog. */
export const VideoInFrench: Story = {
    args: { video: true },
    decorators: [
        (Story) => (
            <I18NProvider>
                <InFrench>
                    <Story />
                </InFrench>
            </I18NProvider>
        ),
    ],
    play: async ({ canvasElement }) => {
        const body = canvasElement.ownerDocument.body;
        const dialog = within(body);
        await expect(
            await dialog.findByRole(
                'button',
                { name: 'Répondre en vidéo' },
                { timeout: 5_000 },
            ),
        ).toBeInTheDocument();
        await expectFits(body);
    },
};

/** An audio call in French. */
export const AudioInFrench: Story = {
    ...VideoInFrench,
    args: { video: false },
    play: async ({ canvasElement }) => {
        const body = canvasElement.ownerDocument.body;
        const dialog = within(body);
        await expect(
            await dialog.findByRole(
                'button',
                { name: 'Répondre' },
                { timeout: 5_000 },
            ),
        ).toBeInTheDocument();
        await expectFits(body);
    },
};

/** A read-only workspace: no answering, only Decline, and why. */
export const ReadOnlyWorkspace: Story = {
    args: { video: true },
    decorators: [
        (Story) => (
            <WorkspaceContext.Provider
                value={{ ready: true, state: 'read_only' }}
            >
                <Story />
            </WorkspaceContext.Provider>
        ),
    ],
    play: async ({ canvasElement }) => {
        const dialog = within(canvasElement.ownerDocument.body);
        await expect(
            await dialog.findByText('This workspace is read-only.'),
        ).toBeInTheDocument();
        await expect(
            dialog.queryByRole('button', { name: /^Answer/ }),
        ).toBeNull();
        await expect(
            dialog.getByRole('button', { name: 'Decline' }),
        ).toBeInTheDocument();
    },
};
