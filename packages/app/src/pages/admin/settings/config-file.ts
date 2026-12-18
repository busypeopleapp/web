import { settingValueError } from '@busypeople/app/pages/admin/settings/schema';
import { SettingsSettingOutputTypeEnum } from '@busypeople/server/client/api';

const T = SettingsSettingOutputTypeEnum;

/** What a sensitive value shows in the file: left as is, it's kept. */
export const MASK = '••••••••';

/** The setting fields the file needs. */
export interface IConfigSetting {
    category: string;
    default: string;
    key: string;
    sensitive?: boolean;
    title: string;
    type: string;
    value: string;
}

/** Types written bare (`true`, `12`); the others are quoted strings. */
const BARE: ReadonlySet<string> = new Set([
    T.Bool,
    T.Duration,
    T.Float32,
    T.Float64,
    T.Int8,
    T.Int16,
    T.Int32,
    T.Int64,
    T.Uint8,
    T.Uint16,
    T.Uint32,
    T.Uint64,
]);

/** A value as written in the file. */
function literal(setting: IConfigSetting, value: string): string {
    if (setting.sensitive && value !== '') return JSON.stringify(MASK);
    return BARE.has(setting.type) && value !== ''
        ? value
        : JSON.stringify(value);
}

interface ISerializeOptions {
    /** The categories, in their order, with their titles. */
    categories: { key: string; title: string }[];
    /** The comment above a setting (its title, default…). */
    comment: (setting: IConfigSetting) => string;
    /** The file's first comment lines. */
    header: string[];
}

/**
 * The settings as a configuration file: a comment section per category,
 * and for each setting a comment, then `key = value`.
 */
export function serializeConfig(
    settings: IConfigSetting[],
    { categories, comment, header }: ISerializeOptions,
): string {
    const lines = header.map((h) => `# ${h}`);
    const known = new Set(categories.map((c) => c.key));
    const sections = [
        ...categories,
        // Settings of a category not listed: last, under its key.
        ...[...new Set(settings.map((s) => s.category))]
            .filter((c) => !known.has(c))
            .map((c) => ({ key: c, title: c })),
    ];
    for (const category of sections) {
        const inside = settings
            .filter((s) => s.category === category.key)
            .sort((a, b) => a.key.localeCompare(b.key));
        if (!inside.length) continue;
        lines.push('', `# ── ${category.title} ──`);
        for (const setting of inside) {
            lines.push(
                '',
                `# ${comment(setting)}`,
                `${setting.key} = ${literal(setting, setting.value)}`,
            );
        }
    }
    return `${lines.join('\n')}\n`;
}

/** A problem on a line of the file. */
export interface IConfigProblem {
    /** For `invalid`: what's wrong with the value. */
    detail?: string;
    /** Its key, when read. */
    key?: string;
    kind: 'duplicate' | 'invalid' | 'syntax' | 'unknown';
    /** 1-based. */
    line: number;
}

/** A value the file changes. */
export interface IConfigChange {
    key: string;
    /** 1-based. */
    line: number;
    value: string;
}

/** `key = value`, then an optional comment. */
const LINE =
    /^\s*([A-Za-z0-9_.-]+)\s*=\s*("(?:[^"\\]|\\.)*"|[^\s#"]+)\s*(?:#.*)?$/;

/**
 * Reads a configuration file against the settings: the values it changes,
 * and its problems (bad lines, unknown or repeated keys, invalid values).
 * Settings left out of it, and masked sensitive values, stay as they are.
 */
export function parseConfig(
    text: string,
    settings: IConfigSetting[],
): { changes: IConfigChange[]; problems: IConfigProblem[] } {
    const byKey = new Map(settings.map((s) => [s.key, s]));
    const seen = new Set<string>();
    const changes: IConfigChange[] = [];
    const problems: IConfigProblem[] = [];
    text.split('\n').forEach((raw, index) => {
        const line = index + 1;
        const trimmed = raw.trim();
        if (trimmed === '' || trimmed.startsWith('#')) return;
        const match = LINE.exec(raw);
        if (!match) {
            problems.push({ kind: 'syntax', line });
            return;
        }
        const [, key, written] = match;
        const setting = byKey.get(key);
        if (!setting) {
            problems.push({ key, kind: 'unknown', line });
            return;
        }
        if (seen.has(key)) {
            problems.push({ key, kind: 'duplicate', line });
            return;
        }
        seen.add(key);
        let value: string;
        if (written.startsWith('"')) {
            try {
                value = JSON.parse(written) as string;
            } catch {
                problems.push({ key, kind: 'syntax', line });
                return;
            }
        } else {
            value = written;
        }
        if (setting.sensitive && value === MASK) return;
        const detail = settingValueError(setting.type, value);
        if (detail !== undefined) {
            problems.push({ detail, key, kind: 'invalid', line });
            return;
        }
        if (value !== setting.value) changes.push({ key, line, value });
    });
    return { changes, problems };
}

/**
 * The file with its sensitive values written out: each one still masked,
 * and known in `secrets`, replaced by its value.
 */
export function revealConfig(
    text: string,
    secrets: ReadonlyMap<string, string>,
): string {
    const masked = JSON.stringify(MASK);
    return text
        .split('\n')
        .map((line) => {
            const match = LINE.exec(line);
            if (!match) return line;
            const [, key, written] = match;
            const secret = secrets.get(key);
            if (written !== masked || secret === undefined) return line;
            return line.replace(written, () => JSON.stringify(secret));
        })
        .join('\n');
}

/**
 * The file with its written-out sensitive values masked again: each one
 * still equal to its value in `secrets` (one changed stays, a change).
 */
export function maskConfig(
    text: string,
    secrets: ReadonlyMap<string, string>,
): string {
    return text
        .split('\n')
        .map((line) => {
            const match = LINE.exec(line);
            if (!match) return line;
            const [, key, written] = match;
            const secret = secrets.get(key);
            if (secret === undefined || !written.startsWith('"')) return line;
            let value: string;
            try {
                value = JSON.parse(written) as string;
            } catch {
                return line;
            }
            if (value !== secret) return line;
            return line.replace(written, () => JSON.stringify(MASK));
        })
        .join('\n');
}
