import {
    isStorageType,
    storageFormSchema,
    type StorageFormValues,
    storageFormValues,
    storageSettingsChanged,
    type StorageType,
} from '@busypeople/app/pages/admin/storages/schema';
import type { StoragesStorageOutput } from '@busypeople/server/client/api';

/** What a secret key shows in the file: left as is, it's kept. */
export const MASK = '••••••••';

/** The secret key field of each type that has one. */
const SECRET_FIELDS: ReadonlySet<string> = new Set([
    'account_key',
    'secret_key',
]);

/** The fields of a storage in the file, by type, in their order. */
const FIELDS = {
    azblob: ['account_url', 'container', 'account_key'],
    local: ['root_path', 'file_mode'],
    s3: [
        'bucket',
        'region',
        'endpoint',
        'access_key',
        'secret_key',
        'use_path_style',
    ],
} as const;
const COMMON = ['id', 'name', 'type', 'default'] as const;
const BOOLEANS: ReadonlySet<string> = new Set(['default', 'use_path_style']);

type Storage = StoragesStorageOutput;
/**
 * The storages' secret keys, by storage id: the S3 secret key, or the Azure
 * Blob account key (empty when it has none).
 */
export type StorageSecrets = ReadonlyMap<string, string>;

const quote = (value: string) => JSON.stringify(value);

/** A storage's form values, its secret key as known (else empty). */
function initialValues(
    storage: Storage,
    secrets: null | StorageSecrets,
): StorageFormValues {
    const values = storageFormValues(storage);
    values.s3.secret_key = secrets?.get(storage.id) ?? '';
    values.azblob.account_key = secrets?.get(storage.id) ?? '';
    return values;
}

/**
 * The storages as a configuration file: one `[[storage]]` table each, the
 * default first, its secret key masked.
 */
export function serializeStorages(
    storages: Storage[],
    header: string[],
): string {
    const lines = header.map((h) => `# ${h}`);
    const sorted = [...storages].sort(
        (a, b) =>
            Number(b.is_default) - Number(a.is_default) ||
            a.name.localeCompare(b.name),
    );
    for (const storage of sorted) {
        const values = storageFormValues(storage);
        lines.push(
            '',
            '[[storage]]',
            `id = ${quote(storage.id)}`,
            `name = ${quote(storage.name)}`,
            `type = ${quote(storage.type)}`,
            `default = ${storage.is_default}`,
        );
        if (storage.type === 'local') {
            lines.push(
                `root_path = ${quote(values.local.root_path)}`,
                `file_mode = ${quote(values.local.file_mode)}`,
            );
        } else if (storage.type === 's3') {
            const s3 = values.s3;
            lines.push(
                `bucket = ${quote(s3.bucket)}`,
                `region = ${quote(s3.region)}`,
                `endpoint = ${quote(s3.endpoint)}`,
                `access_key = ${quote(s3.access_key)}`,
                `secret_key = ${quote(MASK)}`,
                `use_path_style = ${s3.use_path_style}`,
            );
        } else if (storage.type === 'azblob') {
            const azblob = values.azblob;
            lines.push(
                `account_url = ${quote(azblob.account_url)}`,
                `container = ${quote(azblob.container)}`,
                `account_key = ${quote(MASK)}`,
            );
        }
    }
    return `${lines.join('\n')}\n`;
}

/** A problem on a line of the file. */
export interface IStorageProblem {
    /** For `invalid`: what's wrong with the value. */
    detail?: string;
    /** The field or storage it's about. */
    key?: string;
    kind:
        | 'account-key-unknown'
        | 'duplicate-field'
        | 'duplicate-storage'
        | 'invalid'
        | 'outside'
        | 'secret-needed'
        | 'syntax'
        | 'two-defaults'
        | 'type'
        | 'type-needed'
        | 'undefault'
        | 'unknown-field'
        | 'unknown-storage';
    /** 1-based. */
    line: number;
}

/** A value the file changes. */
export interface IStorageChange {
    /** Before (null: empty; a secret key: masked). */
    before: null | string;
    field: string;
    id: string;
    /** 1-based. */
    line: number;
    name: string;
    /** After (null: empty; a secret key: masked). */
    value: null | string;
}

/** What to do with a storage the file changes. */
export interface IStorageUpdate {
    initial: StorageFormValues;
    /** Made the instance default. */
    makeDefault: boolean;
    storage: Storage;
    values: StorageFormValues;
}

/** A storage of the file, valid as written: to test its settings. */
export interface IStorageEntry {
    /** Its storage's id, or `new:<line>` for a new one. */
    key: string;
    name: string;
    /** A new one. */
    new: boolean;
    values: StorageFormValues & { type: StorageType };
}

/** A storage the file creates (a table without an id). */
export interface IStorageCreate {
    /** 1-based: its `[[storage]]` line. */
    line: number;
    /** Made the instance default. */
    makeDefault: boolean;
    values: StorageFormValues & { type: StorageType };
}

interface IBlock {
    fields: Map<string, { line: number; value: boolean | string }>;
    start: number;
}

/** `key = value`, then an optional comment. */
const LINE = /^\s*([a-z_]+)\s*=\s*("(?:[^"\\]|\\.)*"|[^\s#"]+)\s*(?:#.*)?$/;
const TABLE = /^\s*\[\[storage\]\]\s*(?:#.*)?$/;

/** The `[[storage]]` tables of a file, and its lines that aren't any. */
function readBlocks(text: string): {
    blocks: IBlock[];
    problems: IStorageProblem[];
} {
    const blocks: IBlock[] = [];
    const problems: IStorageProblem[] = [];
    text.split('\n').forEach((raw, index) => {
        const line = index + 1;
        const trimmed = raw.trim();
        if (trimmed === '' || trimmed.startsWith('#')) return;
        if (TABLE.test(raw)) {
            blocks.push({ fields: new Map(), start: line });
            return;
        }
        const match = LINE.exec(raw);
        if (!match) {
            problems.push({ kind: 'syntax', line });
            return;
        }
        const block = blocks.at(-1);
        if (!block) {
            problems.push({ key: match[1], kind: 'outside', line });
            return;
        }
        const [, key, written] = match;
        let value: boolean | string;
        if (written.startsWith('"')) {
            try {
                value = JSON.parse(written) as string;
            } catch {
                problems.push({ key, kind: 'syntax', line });
                return;
            }
        } else {
            value =
                written === 'true'
                    ? true
                    : written === 'false'
                      ? false
                      : written;
        }
        if (block.fields.has(key)) {
            problems.push({ key, kind: 'duplicate-field', line });
            return;
        }
        block.fields.set(key, { line, value });
    });
    return { blocks, problems };
}

/**
 * Reads a configuration file against the storages: what it changes, what
 * to send, and its problems. A table with an id updates that storage (an
 * unknown id is a problem); without, it creates one. Storages left out of
 * it stay as they are; a masked secret key is kept (changed S3 settings
 * need it, unless known).
 */
export function parseStorages(
    text: string,
    storages: Storage[],
    secrets: null | StorageSecrets,
): {
    changes: IStorageChange[];
    creates: IStorageCreate[];
    entries: IStorageEntry[];
    problems: IStorageProblem[];
    updates: IStorageUpdate[];
} {
    const { blocks, problems } = readBlocks(text);
    const changes: IStorageChange[] = [];
    const creates: IStorageCreate[] = [];
    const entries: IStorageEntry[] = [];
    const updates: IStorageUpdate[] = [];
    const seen = new Set<string>();
    const defaults: number[] = [];

    for (const block of blocks) {
        const id = block.fields.get('id');
        // No id: a new one.
        if (!id) {
            const created = readNew(block, problems);
            if (created) {
                creates.push(created);
                entries.push({
                    key: `new:${block.start}`,
                    name: created.values.name,
                    new: true,
                    values: created.values,
                });
                changes.push({
                    before: null,
                    field: 'new',
                    id: `new:${block.start}`,
                    line: block.start,
                    name: created.values.name,
                    value: created.values.type,
                });
                const made = block.fields.get('default');
                if (made?.value === true) defaults.push(made.line);
            }
            continue;
        }
        if (typeof id.value !== 'string') {
            problems.push({ key: 'id', kind: 'invalid', line: id.line });
            continue;
        }
        const storage = storages.find((s) => s.id === id.value);
        if (!storage) {
            problems.push({
                key: id.value,
                kind: 'unknown-storage',
                line: id.line,
            });
            continue;
        }
        if (seen.has(storage.id)) {
            problems.push({
                key: storage.name,
                kind: 'duplicate-storage',
                line: id.line,
            });
            continue;
        }
        seen.add(storage.id);
        const type = storage.type as keyof typeof FIELDS;
        const known: readonly string[] = [...COMMON, ...(FIELDS[type] ?? [])];
        let broken = false;
        for (const [key, { line, value }] of block.fields) {
            if (!known.includes(key)) {
                problems.push({ key, kind: 'unknown-field', line });
                broken = true;
            } else if (BOOLEANS.has(key) !== (typeof value === 'boolean')) {
                problems.push({ key, kind: 'invalid', line });
                broken = true;
            }
        }
        const typed = block.fields.get('type');
        if (typed && typed.value !== storage.type) {
            problems.push({
                key: storage.name,
                kind: 'type',
                line: typed.line,
            });
            broken = true;
        }
        if (broken) continue;

        const initial = initialValues(storage, secrets);
        const values: StorageFormValues = structuredClone(initial);
        const text = (key: string) => {
            const field = block.fields.get(key);
            return typeof field?.value === 'string' ? field.value : undefined;
        };
        values.name = text('name') ?? initial.name;
        if (type === 'local') {
            values.local.root_path =
                text('root_path') ?? initial.local.root_path;
            values.local.file_mode =
                text('file_mode') ?? initial.local.file_mode;
        } else if (type === 's3') {
            for (const key of [
                'bucket',
                'region',
                'endpoint',
                'access_key',
            ] as const) {
                values.s3[key] = text(key) ?? initial.s3[key];
            }
            const secret = text('secret_key');
            if (secret !== undefined && secret !== MASK) {
                values.s3.secret_key = secret;
            }
            const pathStyle = block.fields.get('use_path_style')?.value;
            if (typeof pathStyle === 'boolean') {
                values.s3.use_path_style = pathStyle;
            }
        } else if (type === 'azblob') {
            for (const key of ['account_url', 'container'] as const) {
                values.azblob[key] = text(key) ?? initial.azblob[key];
            }
            // Typed out (empty: no key), or masked: kept.
            const key = text('account_key');
            if (key !== undefined && key !== MASK) {
                values.azblob.account_key = key;
            }
        }

        const makeDefault = block.fields.get('default');
        if (makeDefault?.value === true) defaults.push(makeDefault.line);
        if (makeDefault?.value === false && storage.is_default) {
            problems.push({
                key: storage.name,
                kind: 'undefault',
                line: makeDefault.line,
            });
            continue;
        }

        if (values.type !== null) {
            entries.push({
                key: storage.id,
                name: values.name,
                new: false,
                values: { ...values, type: values.type },
            });
        }

        // What changed, field by field.
        const lineOf = (key: string) =>
            block.fields.get(key)?.line ?? block.start;
        const compare = (
            field: string,
            before: boolean | string,
            after: boolean | string,
            masked = false,
        ) => {
            if (before === after) return;
            const shown = (v: boolean | string) =>
                masked ? (v ? MASK : null) : v === '' ? null : String(v);
            changes.push({
                before: shown(before),
                field,
                id: storage.id,
                line: lineOf(field),
                name: storage.name,
                value: shown(after),
            });
        };
        const before = changes.length;
        compare('name', initial.name, values.name);
        compare('default', storage.is_default, makeDefault?.value === true);
        if (type === 'local') {
            compare(
                'root_path',
                initial.local.root_path,
                values.local.root_path,
            );
            compare(
                'file_mode',
                initial.local.file_mode,
                values.local.file_mode,
            );
        } else if (type === 's3') {
            for (const key of [
                'bucket',
                'region',
                'endpoint',
                'access_key',
            ] as const) {
                compare(key, initial.s3[key], values.s3[key]);
            }
            compare(
                'secret_key',
                initial.s3.secret_key,
                values.s3.secret_key,
                true,
            );
            compare(
                'use_path_style',
                initial.s3.use_path_style,
                values.s3.use_path_style,
            );
        } else if (type === 'azblob') {
            for (const key of ['account_url', 'container'] as const) {
                compare(key, initial.azblob[key], values.azblob[key]);
            }
            compare(
                'account_key',
                initial.azblob.account_key,
                values.azblob.account_key,
                true,
            );
        }
        if (changes.length === before) continue;

        // Changed settings are sent whole: an S3 one needs its secret key.
        const settingsChanged = storageSettingsChanged(values, initial);
        if (settingsChanged && type === 's3' && values.s3.secret_key === '') {
            problems.push({
                key: storage.name,
                kind: 'secret-needed',
                line: lineOf('secret_key'),
            });
            continue;
        }
        // An Azure Blob key is optional, and redacted: unless the secrets
        // are shown (or it's typed out), whether it has one is unknown, and
        // the settings sent whole would drop it.
        const keyTyped = ![MASK, undefined].includes(text('account_key'));
        if (
            settingsChanged &&
            type === 'azblob' &&
            secrets === null &&
            !keyTyped
        ) {
            problems.push({
                key: storage.name,
                kind: 'account-key-unknown',
                line: lineOf('account_key'),
            });
            continue;
        }
        const result = storageFormSchema.safeParse(values);
        let invalid = false;
        for (const issue of result.error?.issues ?? []) {
            const field = String(issue.path.at(-1) ?? '');
            // Only the settings sent (and the name) count.
            if (!settingsChanged && field !== 'name') continue;
            problems.push({
                detail: issue.message,
                key: field,
                kind: 'invalid',
                line: lineOf(field),
            });
            invalid = true;
        }
        if (invalid) continue;
        updates.push({
            initial,
            makeDefault: makeDefault?.value === true && !storage.is_default,
            storage,
            values,
        });
    }
    if (defaults.length > 1) {
        for (const line of defaults.slice(1)) {
            problems.push({ kind: 'two-defaults', line });
        }
    }
    problems.sort((a, b) => a.line - b.line);
    return { changes, creates, entries, problems, updates };
}

/**
 * A table without an id: a new storage, read like the create form (type,
 * name, the settings of its type, an S3 secret key typed out); null, its
 * problems reported.
 */
function readNew(
    block: IBlock,
    problems: IStorageProblem[],
): IStorageCreate | null {
    const lineOf = (key: string) => block.fields.get(key)?.line ?? block.start;
    const typed = block.fields.get('type')?.value;
    if (typeof typed !== 'string' || !isStorageType(typed)) {
        problems.push({ kind: 'type-needed', line: lineOf('type') });
        return null;
    }
    const known: readonly string[] = [
        'name',
        'type',
        'default',
        ...FIELDS[typed],
    ];
    let broken = false;
    for (const [key, { line, value }] of block.fields) {
        if (!known.includes(key)) {
            problems.push({ key, kind: 'unknown-field', line });
            broken = true;
        } else if (BOOLEANS.has(key) !== (typeof value === 'boolean')) {
            problems.push({ key, kind: 'invalid', line });
            broken = true;
        }
    }
    if (broken) return null;

    const text = (key: string) => {
        const field = block.fields.get(key);
        return typeof field?.value === 'string' ? field.value : undefined;
    };
    const type = typed;
    const values = { ...storageFormValues(), type };
    values.name = text('name') ?? '';
    if (type === 'azblob') {
        // The key is optional: masked or left out, there's none.
        const key = text('account_key');
        values.azblob = {
            account_key: key === undefined || key === MASK ? '' : key,
            account_url: text('account_url') ?? '',
            container: text('container') ?? '',
        };
    } else if (type === 'local') {
        values.local = {
            file_mode: text('file_mode') ?? values.local.file_mode,
            root_path: text('root_path') ?? '',
        };
    } else {
        const secret = text('secret_key');
        if (secret === undefined || secret === MASK || secret === '') {
            problems.push({
                key: values.name,
                kind: 'secret-needed',
                line: lineOf('secret_key'),
            });
            return null;
        }
        values.s3 = {
            access_key: text('access_key') ?? '',
            bucket: text('bucket') ?? '',
            endpoint: text('endpoint') ?? '',
            region: text('region') ?? '',
            secret_key: secret,
            use_path_style: block.fields.get('use_path_style')?.value === true,
        };
    }
    const result = storageFormSchema.safeParse(values);
    if (!result.success) {
        for (const issue of result.error.issues) {
            const field = String(issue.path.at(-1) ?? '');
            problems.push({
                detail: issue.message,
                key: field,
                kind: 'invalid',
                line: lineOf(field),
            });
        }
        return null;
    }
    return {
        line: block.start,
        makeDefault: block.fields.get('default')?.value === true,
        values,
    };
}

/** Each secret key line's storage id, by line index. */
function secretLines(text: string): Map<number, string> {
    const lines = text.split('\n');
    const found = new Map<number, string>();
    let id: null | string = null;
    let secretAt: null | number = null;
    const close = () => {
        if (id !== null && secretAt !== null) found.set(secretAt, id);
        id = null;
        secretAt = null;
    };
    lines.forEach((raw, index) => {
        if (TABLE.test(raw)) {
            close();
            return;
        }
        const match = LINE.exec(raw);
        if (!match) return;
        if (match[1] === 'id' && match[2].startsWith('"')) {
            try {
                id = JSON.parse(match[2]) as string;
            } catch {
                id = null;
            }
        }
        if (SECRET_FIELDS.has(match[1])) secretAt = index;
    });
    close();
    return found;
}

/** Replaces a secret key line's value. */
function rewrite(
    text: string,
    change: (id: string, value: string) => null | string,
): string {
    const lines = text.split('\n');
    for (const [index, id] of secretLines(text)) {
        const match = LINE.exec(lines[index])!;
        let value: string;
        try {
            value = JSON.parse(match[2]) as string;
        } catch {
            continue;
        }
        const next = change(id, value);
        if (next !== null) {
            lines[index] = lines[index].replace(match[2], () => quote(next));
        }
    }
    return lines.join('\n');
}

/** The file with the masked secret keys known written out. */
export function revealStorages(text: string, secrets: StorageSecrets): string {
    return rewrite(text, (id, value) =>
        value === MASK && secrets.has(id) ? secrets.get(id)! : null,
    );
}

/** The file with its written-out secret keys masked again (unchanged). */
export function maskStorages(text: string, secrets: StorageSecrets): string {
    return rewrite(text, (id, value) =>
        secrets.get(id) === value ? MASK : null,
    );
}
