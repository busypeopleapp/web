import { type ComponentType, useState } from 'react';

import type { ProjectsApi } from '@busypeople/server/client/api';
import { TaskPicker } from '@busypeople/ui/components/task-picker';
import APIContext from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import ReferencesContext from '@busypeople/ui/hooks/references/context';
import referencesDefault from '@busypeople/ui/hooks/references/default';
import WorkspaceContext, {
    type Workspace,
} from '@busypeople/ui/hooks/workspace/context';
import { cn } from '@busypeople/ui/lib/utils';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

const byNumber = fn(async () => ({
    data: { id: 't7', name: 'Ship it', number: 7, project: 'p1' },
}));
const tasksGet = fn(async (...args: unknown[]) => ({
    data: {
        list:
            args[1] === 'p1' && args[5] === 'spec'
                ? [
                      {
                          id: 't1',
                          name: 'Write the specs',
                          number: 1,
                          project: 'p1',
                      },
                  ]
                : [],
    },
}));

const withServices = (Story: ComponentType) => (
    <APIContext.Provider
        value={{
            ...apiDefault,
            projects: {
                projectsIdTasksGet: tasksGet,
                projectsMyGet: async () => ({
                    data: { list: [{ id: 'p1', name: 'Website' }] },
                }),
                projectsTasksByNumberNumberGet: byNumber,
            } as unknown as ProjectsApi,
            ready: true,
        }}
    >
        <WorkspaceContext.Provider
            value={{ ready: true, workspace: { id: 'w1' } as Workspace }}
        >
            <ReferencesContext.Provider
                value={{
                    ...referencesDefault,
                    active: true,
                    get: ((kind: string) =>
                        kind === 'task'
                            ? { name: 'Ship it', number: 7 }
                            : undefined) as typeof referencesDefault.get,
                }}
            >
                <div className={cn('w-96')}>
                    <Story />
                </div>
            </ReferencesContext.Provider>
        </WorkspaceContext.Provider>
    </APIContext.Provider>
);

const Harness = ({ onPicked }: { onPicked: (id: null | string) => void }) => {
    const [value, setValue] = useState<null | string>(null);
    return (
        <TaskPicker
            value={value}
            onChange={(id) => {
                setValue(id);
                onPicked(id);
            }}
        />
    );
};

const meta: Meta<typeof Harness> = {
    args: { onPicked: fn() },
    component: Harness,
    decorators: [withServices],
    title: 'UI/TaskPicker',
};

export default meta;
type Story = StoryObj<typeof Harness>;

/** By its number: found at once, picked, then shown as a chip. */
export const ByNumber: Story = {
    play: async ({ args, canvas }) => {
        await userEvent.type(canvas.getByRole('textbox'), '#7');
        await userEvent.click(
            await canvas.findByRole('option', { name: /#7\s*Ship it/ }),
        );
        await expect(args.onPicked).toHaveBeenCalledWith('t7');
        await expect(byNumber).toHaveBeenCalledWith('w1', 7);
        await waitFor(() =>
            expect(
                canvas.getByRole('button', { name: 'Pick another task' }),
            ).toBeInTheDocument(),
        );
    },
};

/** By its name: searched in the user's projects, with the project's name. */
export const ByName: Story = {
    play: async ({ args, canvas }) => {
        await userEvent.type(canvas.getByRole('textbox'), 'spec');
        const option = await canvas.findByRole('option', {
            name: /Write the specs/,
        });
        await expect(within(option).getByText('Website')).toBeInTheDocument();
        await userEvent.click(option);
        await expect(args.onPicked).toHaveBeenCalledWith('t1');
    },
};
