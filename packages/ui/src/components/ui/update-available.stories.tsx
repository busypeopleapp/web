import { UpdateAvailableButton } from '@busypeople/ui/components/update-available';
import useUpdateAvailable from '@busypeople/ui/hooks/version/use-update-available';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor } from 'storybook/test';

const LABEL =
    'A new version of BusyPeople is available. Reload the page to get it.';

/** The button, shown once the deployed version differs from `running`. */
const Harness = ({
    deployed,
    onReload,
    running,
}: {
    deployed: unknown;
    onReload: () => void;
    running: string;
}) => {
    const available = useUpdateAvailable(running, {
        load: () => Promise.resolve(deployed),
    });
    return (
        <div>
            <span data-testid="state">{available ? 'update' : 'current'}</span>
            {available && <UpdateAvailableButton onReload={onReload} />}
        </div>
    );
};

const meta: Meta<typeof Harness> = {
    args: { onReload: fn() },
    component: Harness,
    title: 'UI/UpdateAvailable',
};

export default meta;
type Story = StoryObj<typeof Harness>;

/** Another version deployed: the button, whose click reloads. */
export const NewVersion: Story = {
    args: { deployed: { version: 'v0.5.1' }, running: 'v0.5.0' },
    play: async ({ args, canvas }) => {
        const button = await canvas.findByRole('button', { name: LABEL });
        await userEvent.click(button);
        await expect(args.onReload).toHaveBeenCalledOnce();
    },
};

/** The same version: nothing. */
export const UpToDate: Story = {
    args: { deployed: { version: 'v0.5.0' }, running: 'v0.5.0' },
    play: async ({ canvas }) => {
        // The check has had its answer.
        await new Promise((resolve) => setTimeout(resolve, 50));
        await expect(canvas.getByTestId('state')).toHaveTextContent('current');
        await expect(canvas.queryByRole('button')).toBeNull();
    },
};

/** A development build, or no version file deployed: never. */
export const NothingToCompare: Story = {
    args: { deployed: { version: 'v0.5.1' }, running: 'dev' },
    play: async ({ canvas }) => {
        await new Promise((resolve) => setTimeout(resolve, 50));
        await expect(canvas.getByTestId('state')).toHaveTextContent('current');
    },
};

/** A part of the app failed to load: checked again at once. */
export const AfterAFailedLoad: Story = {
    args: { running: 'v0.5.0' },
    play: async ({ canvas }) => {
        await expect(canvas.getByTestId('state')).toHaveTextContent('current');
        window.dispatchEvent(new Event('vite:preloadError'));
        await waitFor(() =>
            expect(canvas.getByTestId('state')).toHaveTextContent('update'),
        );
    },
    render: (args) => {
        // Up to date at first, then deployed again.
        let calls = 0;
        const load = () =>
            Promise.resolve({ version: calls++ === 0 ? 'v0.5.0' : 'v0.6.0' });
        return <LoadHarness load={load} running={args.running} />;
    },
};

/** `Harness` with its own reading of the file. */
const LoadHarness = ({
    load,
    running,
}: {
    load: () => Promise<unknown>;
    running: string;
}) => {
    const available = useUpdateAvailable(running, { load });
    return <span data-testid="state">{available ? 'update' : 'current'}</span>;
};
