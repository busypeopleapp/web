import type { ILicence } from '@busypeople/lib/licences/types';
import {
    type ILicenceSource,
    LicenceList,
} from '@busypeople/ui/components/licence-list';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, within } from 'storybook/test';

const MEDIAPIPE: ILicence = {
    licence: 'Apache-2.0',
    modification: 'Modified by BusyPeople: the usage statistics are removed.',
    name: '@mediapipe/tasks-vision',
    source: 'http://mediapipe.dev',
    text: 'Apache License\nVersion 2.0, January 2004',
    version: '1.3.0',
};
const JED: ILicence = {
    licence: 'MIT',
    modification: '',
    name: 'jed',
    // Not a web address: shown nowhere, never a link.
    source: 'git://example.com/jed.git',
    text: 'Copyright JS Foundation and other contributors',
    version: '1.1.1',
};
const SECLISTS: ILicence = {
    licence: 'MIT',
    modification: '',
    name: 'SecLists',
    source: '',
    text: 'Copyright (c) 2018 Daniel Miessler',
    version: '',
};
const PGX: ILicence = {
    licence: 'MIT',
    modification: '',
    name: 'github.com/jackc/pgx/v5',
    source: 'https://github.com/jackc/pgx',
    text: 'Copyright (c) 2013-2021 Jack Christensen',
    version: 'v5.7.0',
};
const WEB: ILicenceSource = {
    licences: [MEDIAPIPE, JED, SECLISTS],
    origin: 'web',
};
const SERVER: ILicenceSource = { licences: [PGX, SECLISTS], origin: 'server' };

const meta = {
    args: { sources: [WEB, SERVER] },
    component: LicenceList,
    title: 'Components/LicenceList',
} satisfies Meta<typeof LicenceList>;

export default meta;
type Story = StoryObj<typeof meta>;

export const LabelsEachPackage: Story = {
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await expect(canvas.getByText('4 packages')).toBeVisible();
        await expect(
            canvas.getByRole('button', { name: /jed.*Web application/ }),
        ).toBeVisible();
        await expect(
            canvas.getByRole('button', { name: /pgx.*Server/ }),
        ).toBeVisible();
        // Shipped by both: once.
        await expect(
            canvas.getByRole('button', {
                name: /SecLists.*Web application.*Server/,
            }),
        ).toBeVisible();
    },
};

export const OpensAText: Story = {
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await expect(canvas.queryByText(/Version 2\.0/)).toBeNull();
        await userEvent.click(
            canvas.getByRole('button', { name: /mediapipe/ }),
        );
        await expect(await canvas.findByText(/Version 2\.0/)).toBeVisible();
        await expect(canvas.getByText(/^Modified by BusyPeople/)).toBeVisible();
        await expect(canvas.getByRole('link')).toHaveAttribute(
            'href',
            'http://mediapipe.dev',
        );
    },
};

export const LinksWebAddressesOnly: Story = {
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await userEvent.click(canvas.getByRole('button', { name: /jed/ }));
        await expect(await canvas.findByText(/JS Foundation/)).toBeVisible();
        await expect(canvas.queryByRole('link')).toBeNull();
    },
};

export const ShowsOneOrigin: Story = {
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        const web = canvas.getByRole('checkbox', { name: 'Web application' });
        const server = canvas.getByRole('checkbox', { name: 'Server' });
        await expect(web).toBeChecked();
        await expect(server).toBeChecked();
        await userEvent.click(web);
        await expect(canvas.getByText('2 packages')).toBeVisible();
        await expect(canvas.queryByRole('button', { name: /jed/ })).toBeNull();
        await userEvent.click(server);
        await expect(canvas.getByText('0 packages')).toBeVisible();
        await userEvent.click(web);
        await expect(canvas.getByText('3 packages')).toBeVisible();
    },
};

export const ShowsSomeLicences: Story = {
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        const body = within(canvasElement.ownerDocument.body);
        await userEvent.click(
            canvas.getByRole('button', {
                name: 'Filter by license: All licenses',
            }),
        );
        await userEvent.click(
            await body.findByRole('checkbox', { name: 'Apache-2.0' }),
        );
        await expect(canvas.getByText('1 package')).toBeVisible();
        // Still open: another one.
        await userEvent.click(body.getByRole('checkbox', { name: 'MIT' }));
        await expect(canvas.getByText('4 packages')).toBeVisible();
        await userEvent.click(
            body.getByRole('checkbox', { name: 'Apache-2.0' }),
        );
        await expect(canvas.getByText('3 packages')).toBeVisible();
        await userEvent.click(
            body.getByRole('button', { name: 'All licenses' }),
        );
        await expect(canvas.getByText('4 packages')).toBeVisible();
    },
};

export const Searches: Story = {
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        const search = canvas.getByRole('searchbox');
        await userEvent.type(search, 'apache');
        await expect(canvas.getByText('1 package')).toBeVisible();
        await userEvent.click(canvas.getByRole('checkbox', { name: /Web/ }));
        await expect(canvas.getByText('0 packages')).toBeVisible();
        await expect(canvas.queryByRole('list')).toBeNull();
    },
};

/** The desktop app, with its own label. */
export const Desktop: Story = {
    args: { sources: [{ ...WEB, origin: 'desktop' }, SERVER] },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await expect(
            canvas.getByRole('checkbox', { name: 'Desktop application' }),
        ).toBeChecked();
        await expect(
            canvas.getByRole('button', { name: /jed.*Desktop application/ }),
        ).toBeVisible();
    },
};

export const Loading: Story = {
    args: { sources: [WEB, { licences: null, origin: 'server' }] },
    play: async ({ canvasElement }) => {
        await expect(within(canvasElement).queryByRole('searchbox')).toBeNull();
    },
};

/** One list can't be read: told, and the other is shown. */
export const OneFailed: Story = {
    args: {
        sources: [WEB, { failed: true, licences: null, origin: 'server' }],
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await expect(canvas.getByRole('alert')).toHaveTextContent('Server');
        await expect(canvas.getByText('3 packages')).toBeVisible();
    },
};
