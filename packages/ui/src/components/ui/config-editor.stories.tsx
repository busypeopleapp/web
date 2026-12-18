import { ConfigEditor } from '@busypeople/ui/components/config-editor';
import {
    type IConfigEditorCheck,
    RevealError,
} from '@busypeople/ui/lib/config-editor';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

const MASK = '••••••••';
const FILE = ['# Example', 'size = 10', `token = "${MASK}"`, ''].join('\n');
const SECRET = 'abc';

/** `key = value` lines against the values above (the secret, if known). */
const check = (text: string, secrets: null | string): IConfigEditorCheck => {
    const changes: IConfigEditorCheck['changes'] = [];
    const problems: IConfigEditorCheck['problems'] = [];
    text.split('\n').forEach((raw, i) => {
        const line = i + 1;
        if (!raw.trim() || raw.startsWith('#')) return;
        const match = /^(\w+) = (.+)$/.exec(raw);
        if (!match) {
            problems.push({ line, message: 'Not a “key = value” line.' });
            return;
        }
        const [, key, value] = match;
        const before =
            key === 'size' ? '10' : `"${secrets !== null ? SECRET : MASK}"`;
        if (value !== before) {
            changes.push({ before, key, label: key, line, value });
        }
    });
    return { changes, problems };
};

const secrets = (refuse: boolean) => ({
    hide: (text: string, secret: string) =>
        text.replace(`token = "${secret}"`, `token = "${MASK}"`),
    reveal: () =>
        refuse
            ? Promise.reject(new RevealError('Not revealed by the server.'))
            : Promise.resolve(SECRET),
    show: (text: string, secret: string) =>
        text.replace(`token = "${MASK}"`, `token = "${secret}"`),
});

const meta: Meta<typeof ConfigEditor<string>> = {
    args: {
        check,
        file: FILE,
        fileName: 'example.toml',
        onApply: fn(() => Promise.resolve([])),
    },
    component: ConfigEditor<string>,
    title: 'UI/ConfigEditor',
};
export default meta;
type Story = StoryObj<typeof ConfigEditor<string>>;

/** Typing: the change and the problem show beside the file. */
export const ChecksAsYouType: Story = {
    play: async ({ args, canvas }) => {
        const editor = canvas.getByRole('textbox', { name: 'Configuration' });
        await userEvent.clear(editor);
        await userEvent.type(editor, 'size = 20{enter}oops');
        await expect(canvas.getByText('Line 2')).toBeVisible();
        await expect(
            canvas.getByText(/Not a “key = value” line/),
        ).toBeVisible();
        // A problem blocks applying.
        await expect(
            canvas.getByRole('button', { name: 'Apply 1 change' }),
        ).toBeDisabled();
        await userEvent.type(editor, '{backspace>4}');
        await userEvent.click(
            canvas.getByRole('button', { name: 'Apply 1 change' }),
        );
        await waitFor(() => expect(args.onApply).toHaveBeenCalledOnce());
    },
};

/** Include secrets: written out with a warning, and masked again. */
export const RevealsSecrets: Story = {
    args: { secrets: secrets(false) },
    play: async ({ canvas }) => {
        const editor = canvas.getByRole<HTMLTextAreaElement>('textbox', {
            name: 'Configuration',
        });
        await userEvent.click(
            canvas.getByRole('checkbox', { name: 'Include secrets' }),
        );
        await waitFor(() => expect(editor.value).toContain('token = "abc"'));
        await expect(canvas.getByText(/clear text/)).toBeVisible();
        // Shown, not changed.
        await expect(canvas.getByText('No changes yet.')).toBeVisible();
        await userEvent.click(
            canvas.getByRole('checkbox', { name: 'Include secrets' }),
        );
        await expect(editor.value).toContain(`token = "${MASK}"`);
    },
};

/** A reveal refused: why, and nothing written out. */
export const RevealRefused: Story = {
    args: { secrets: secrets(true) },
    play: async ({ canvas }) => {
        await userEvent.click(
            canvas.getByRole('checkbox', { name: 'Include secrets' }),
        );
        await expect(
            await canvas.findByText('Not revealed by the server.'),
        ).toBeVisible();
        await expect(
            canvas.getByRole('checkbox', { name: 'Include secrets' }),
        ).not.toBeChecked();
        await expect(
            within(
                canvas.getByRole('textbox', { name: 'Configuration' }),
            ).queryByText('abc'),
        ).toBeNull();
    },
};
