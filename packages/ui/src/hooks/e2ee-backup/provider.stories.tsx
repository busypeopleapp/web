import * as React from 'react';

import type {
    E2eeApi,
    E2eeBackupOutput,
    E2eeIdentityOutput,
    ValidationsApi,
} from '@busypeople/server/client/api';
import APIContext from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import AuthContext, { type User } from '@busypeople/ui/hooks/auth/context';
import authDefault from '@busypeople/ui/hooks/auth/default';
import BackupProvider from '@busypeople/ui/hooks/e2ee-backup/provider';
import useBackup from '@busypeople/ui/hooks/e2ee-backup/use';
import E2EEProvider from '@busypeople/ui/hooks/e2ee/provider';
import useE2EE from '@busypeople/ui/hooks/e2ee/use';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';

const ME = '01900000-0000-7000-8000-0000000000a1';
const PASSWORD = 'Correct-Horse-Battery-Staple-42!';
const CHANGED = 'Another-Horse-Battery-Staple-43!';
/** Strong enough for the policy (75 bits), but a common one. */
const COMMON = 'MailCreated5240';

const notFound = () => Promise.reject({ response: { status: 404 } });

/** A fake server: one user's identity, devices and key backup. */
function createServer() {
    let identity: E2eeIdentityOutput | null = null;
    let backup: E2eeBackupOutput | null = null;
    const chunks: { chunk: string; id: string; version: number }[] = [];
    let restored = 0;
    /** What the browsers sent, every argument of every call. */
    const sent: string[] = [];
    const recorded = <T extends object>(name: string, api: object) =>
        new Proxy(api as Record<string, (...args: unknown[]) => unknown>, {
            get:
                (target, route: string) =>
                (...args: unknown[]) => {
                    sent.push(`${name}.${route} ${JSON.stringify(args)}`);
                    return target[route]?.(...args) ?? notFound();
                },
        }) as unknown as T;
    let next = 0;
    const uuid = () =>
        `01900000-0000-7000-8000-${String(++next).padStart(12, '0')}`;

    const e2ee = recorded<E2eeApi>('e2ee', {
        e2eeBackupChunksGet: () =>
            Promise.resolve({
                data: {
                    list: chunks
                        .filter((c) => c.version === backup?.version)
                        .map((c) => ({
                            chunk: c.chunk,
                            created_at: '',
                            id: c.id,
                        })),
                    withheld: [],
                },
            }),
        e2eeBackupChunksPost: (input: { chunk: string; version: number }) => {
            chunks.push({ ...input, id: uuid() });
            return Promise.resolve({ data: {} });
        },
        e2eeBackupGet: () =>
            backup ? Promise.resolve({ data: { ...backup } }) : notFound(),
        e2eeBackupPatch: (input: {
            password_params: string;
            password_wrap: string;
        }) => {
            backup = { ...backup!, ...input };
            return Promise.resolve({ data: backup });
        },
        e2eeBackupPolicyGet: () =>
            Promise.resolve({
                data: { allow_common: false, min_entropy_bits: 75 },
            }),
        e2eeBackupPut: (input: {
            password_params: string;
            password_wrap: string;
            recovery_wrap: string;
        }) => {
            backup = {
                chunks_count: 0,
                created_at: '',
                password_method: 'argon2id',
                size_bytes: 0,
                updated_at: '',
                version: (backup?.version ?? 0) + 1,
                ...input,
            };
            return Promise.resolve({ data: backup });
        },
        e2eeBackupRestoredPost: () => {
            restored++;
            return Promise.resolve({});
        },
        e2eeDevicesIdKeyPackagesGet: () =>
            Promise.resolve({ data: { count: 100 } }),
        e2eeDevicesIdKeyPackagesPost: () =>
            Promise.resolve({ data: { count: 100 } }),
        e2eeDevicesPost: (input: {
            credential: string;
            name: string;
            signature: string;
        }) => {
            const device = {
                created_at: '',
                id: uuid(),
                identity_version: identity!.version,
                user: ME,
                ...input,
            };
            identity!.devices.push(device);
            return Promise.resolve({ data: device });
        },
        e2eeIdentityGet: () =>
            identity
                ? Promise.resolve({
                      data: { ...identity, devices: [...identity.devices] },
                  })
                : notFound(),
        e2eeIdentityPut: (input: { signing_key: string }) => {
            identity = {
                changed_at: '',
                devices: [],
                signing_key: input.signing_key,
                user: ME,
                version: 1,
            };
            return Promise.resolve({ data: identity });
        },
    });

    // The login passwords' check: never asked about this one.
    const validations = recorded<ValidationsApi>('validations', {});

    // One browser: its own server URL keeps its secrets apart.
    const Browser = ({
        children,
        name,
    }: React.PropsWithChildren<{ name: string }>) => (
        <APIContext.Provider
            value={{
                ...apiDefault,
                e2ee,
                serverURL: `https://backup-story-${name}`,
                validations,
            }}
        >
            <AuthContext.Provider
                value={{
                    ...authDefault,
                    ready: true,
                    user: { id: ME } as User,
                }}
            >
                <E2EEProvider>
                    <BackupProvider>{children}</BackupProvider>
                </E2EEProvider>
            </AuthContext.Provider>
        </APIContext.Provider>
    );

    return {
        Browser,
        chunks: () => chunks.length,
        restored: () => restored,
        sent,
    };
}

let recoveryKey = '';

function Panel({ label }: { label: string }) {
    const e2ee = useE2EE();
    const backup = useBackup();
    const [weak, setWeak] = React.useState('');
    const [changed, setChanged] = React.useState(false);
    // As the form does: used once checked.
    const choose = async (
        password: string,
        use: (password: string) => Promise<void>,
    ) => {
        const problem = await backup.checkPassword(password);
        setWeak(problem ?? '');
        if (!problem) await use(password);
    };
    return (
        <section aria-label={label}>
            <p data-testid="e2ee">{e2ee.status}</p>
            <p data-testid="backup">{backup.status}</p>
            <output data-testid="weak">{weak}</output>
            <button type="button" onClick={() => void e2ee.setUp(label)}>
                set up encryption
            </button>
            <button type="button" onClick={e2ee.refresh}>
                refresh
            </button>
            <button
                type="button"
                onClick={() =>
                    void backup
                        .checkPassword('short')
                        .then((p) => setWeak(p ?? ''))
                }
            >
                check weak
            </button>
            <button
                type="button"
                onClick={() =>
                    void choose(PASSWORD, async (password) => {
                        recoveryKey = await backup.setUp(password);
                    })
                }
            >
                set up backup
            </button>
            <button
                type="button"
                onClick={() => void choose(COMMON, backup.changePassword)}
            >
                change to a common password
            </button>
            <button
                type="button"
                onClick={() => {
                    setChanged(false);
                    void choose(CHANGED, backup.changePassword).then(() =>
                        setChanged(true),
                    );
                }}
            >
                change password
            </button>
            {changed && <p>password changed</p>}
            <button
                type="button"
                onClick={() =>
                    void backup.restore({ recovery: recoveryKey }, label)
                }
            >
                restore
            </button>
        </section>
    );
}

const meta: Meta<typeof Panel> = {
    component: Panel,
    title: 'Hooks/useBackup',
};

export default meta;
type Story = StoryObj<typeof Panel>;

const TIMEOUT = { timeout: 20_000 };
const server = createServer();

/**
 * A browser sets up encryption and a backup (its identity uploaded);
 * another one, with no keys, restores from the recovery key.
 */
export const SetUpAndRestore: Story = {
    play: async ({ canvasElement }) => {
        const panel = (name: string) =>
            within(
                canvasElement.querySelector<HTMLElement>(
                    `[aria-label="${name}"]`,
                )!,
            );
        const laptop = panel('Laptop');
        const phone = panel('Phone');
        await waitFor(
            () => expect(laptop.getByTestId('e2ee')).toHaveTextContent('none'),
            TIMEOUT,
        );
        await userEvent.click(
            laptop.getByRole('button', { name: 'set up encryption' }),
        );
        await waitFor(
            () =>
                expect(laptop.getByTestId('backup')).toHaveTextContent('none'),
            TIMEOUT,
        );
        // Too weak for a master password.
        await userEvent.click(
            laptop.getByRole('button', { name: 'check weak' }),
        );
        await waitFor(
            () => expect(laptop.getByTestId('weak')).not.toBeEmptyDOMElement(),
            TIMEOUT,
        );
        await userEvent.click(
            laptop.getByRole('button', { name: 'set up backup' }),
        );
        await waitFor(
            () =>
                expect(laptop.getByTestId('backup')).toHaveTextContent('ready'),
            TIMEOUT,
        );
        await waitFor(
            () => expect(server.chunks()).toBeGreaterThan(0),
            TIMEOUT,
        );
        expect(recoveryKey).toMatch(/^[0-9A-Z]{4}(-[0-9A-Z]{4}){12}$/);

        // The phone holds no keys: it may restore.
        await userEvent.click(phone.getByRole('button', { name: 'refresh' }));
        await waitFor(
            () =>
                expect(phone.getByTestId('backup')).toHaveTextContent(
                    'restorable',
                ),
            TIMEOUT,
        );
        await userEvent.click(phone.getByRole('button', { name: 'restore' }));
        await waitFor(
            () => expect(phone.getByTestId('e2ee')).toHaveTextContent('ready'),
            TIMEOUT,
        );
        await waitFor(
            () =>
                expect(phone.getByTestId('backup')).toHaveTextContent('ready'),
            TIMEOUT,
        );
        expect(server.restored()).toBe(1);
    },
    render: () => (
        <>
            <server.Browser name="laptop">
                <Panel label="Laptop" />
            </server.Browser>
            <server.Browser name="phone">
                <Panel label="Phone" />
            </server.Browser>
        </>
    ),
};

const secretServer = createServer();

/**
 * A master password is checked in the browser, a common one refused, and
 * goes in no request: neither when it is chosen, nor when it is changed.
 */
export const PasswordStaysHere: Story = {
    play: async ({ canvas }) => {
        const click = (name: string) =>
            userEvent.click(canvas.getByRole('button', { name }));
        const shows = (id: string, text: RegExp | string) =>
            waitFor(
                () => expect(canvas.getByTestId(id)).toHaveTextContent(text),
                TIMEOUT,
            );
        await shows('e2ee', 'none');
        await click('set up encryption');
        await shows('backup', 'none');
        await click('set up backup');
        await shows('backup', 'ready');
        await click('change to a common password');
        await shows('weak', /too common/i);
        await click('change password');
        await canvas.findByText('password changed', {}, TIMEOUT);
        await expect(canvas.getByTestId('weak')).toBeEmptyDOMElement();

        const { sent } = secretServer;
        const count = (route: string) =>
            sent.filter((s) => s.startsWith(`e2ee.${route} `)).length;
        await expect(count('e2eeBackupPut')).toBe(1);
        await expect(count('e2eeBackupPatch')).toBe(1);
        await expect(sent.join('\n')).not.toContain('validations.');
        for (const password of [PASSWORD, CHANGED, COMMON]) {
            await expect(sent.join('\n')).not.toContain(password);
        }
    },
    render: () => (
        <secretServer.Browser name="secret">
            <Panel label="Laptop" />
        </secretServer.Browser>
    ),
};
