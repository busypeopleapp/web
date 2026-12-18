import * as React from 'react';

import { IncomingCall } from '@busypeople/ui/components/incoming-call';
import I18NProvider from '@busypeople/ui/hooks/i18n/provider';
import useI18N from '@busypeople/ui/hooks/i18n/use';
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
        await userEvent.click(
            dialog.getByRole('button', { name: 'Answer with video' }),
        );
        await expect(args.onAnswer).toHaveBeenCalledWith('video');
    },
};

/** Outside working hours: only Decline, and why. */
export const AnswerBlocked: Story = {
    args: {
        answerBlocked: 'Outside working hours: calls are unavailable.',
        video: true,
    },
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
