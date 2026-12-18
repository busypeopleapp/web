import type { IPotEntry } from '@busypeople/lib/i18n/extract/types';

/**
 * Escapes a string for use in a PO/POT file.
 */
function escapePoString(s: string): string {
    return s
        .replace(/\\/g, '\\\\')
        .replace(/"/g, '\\"')
        .replace(/\t/g, '\\t')
        .replace(/\n/g, '\\n');
}

/**
 * Formats a msgid/msgstr value, handling multi-line strings.
 * Multi-line strings use the PO convention: empty first line,
 * then each segment on its own line.
 */
function formatPoString(key: string, value: string): string {
    const escaped = escapePoString(value);

    if (!escaped.includes('\\n') || escaped.endsWith('\\n')) {
        return `${key} "${escaped}"`;
    }

    // Multi-line: split on \n boundaries
    const parts = escaped.split('\\n');
    const lines = parts.map((part, i) => {
        const suffix = i < parts.length - 1 ? '\\n' : '';
        return `"${part}${suffix}"`;
    });
    return `${key} ""\n${lines.join('\n')}`;
}

/**
 * Sorts entries by first reference (file path, then line number).
 */
function sortEntries(entries: IPotEntry[]): IPotEntry[] {
    return [...entries].sort((a, b) => {
        const refA = a.references[0];
        const refB = b.references[0];
        if (!refA || !refB) return 0;
        return refA.file.localeCompare(refB.file) || refA.line - refB.line;
    });
}

/**
 * Generates a POT file string from extracted entries.
 *
 * @param entries - Deduplicated and sorted pot entries.
 */
export function generatePot(entries: IPotEntry[]): string {
    const lines: string[] = [];

    // Header
    lines.push(
        '# SOME DESCRIPTIVE TITLE.',
        "# Copyright (C) YEAR THE PACKAGE'S COPYRIGHT HOLDER",
        '# This file is distributed under the same license as the PACKAGE package.',
        '#',
        'msgid ""',
        'msgstr ""',
        '"Content-Type: text/plain; charset=UTF-8\\n"',
        '"Content-Transfer-Encoding: 8bit\\n"',
    );

    for (const entry of sortEntries(entries)) {
        lines.push('');

        // Translator comment
        if (entry.comment) {
            lines.push(`#. ${entry.comment}`);
        }

        // Flags
        if (entry.flags && entry.flags.length > 0) {
            lines.push(`#, ${entry.flags.join(', ')}`);
        }

        // Reference comments
        for (const ref of entry.references) {
            lines.push(`#: ${ref.file}:${ref.line}`);
        }

        // Context
        if (entry.msgctxt) {
            lines.push(formatPoString('msgctxt', entry.msgctxt));
        }

        // Message ID
        lines.push(formatPoString('msgid', entry.msgid));

        // Plural
        if (entry.msgidPlural) {
            lines.push(formatPoString('msgid_plural', entry.msgidPlural));
            lines.push('msgstr[0] ""');
            lines.push('msgstr[1] ""');
        } else {
            lines.push('msgstr ""');
        }
    }

    lines.push('');
    return lines.join('\n');
}

/**
 * Groups entries by domain and generates one POT string per domain.
 *
 * @param entries - Deduplicated and sorted pot entries.
 * @returns A map of domain name to POT file content.
 */
export function generatePotByDomain(entries: IPotEntry[]): Map<string, string> {
    const byDomain = new Map<string, IPotEntry[]>();
    for (const entry of entries) {
        const list = byDomain.get(entry.domain);
        if (list) {
            list.push(entry);
        } else {
            byDomain.set(entry.domain, [entry]);
        }
    }

    const result = new Map<string, string>();
    for (const [domain, domainEntries] of byDomain) {
        result.set(domain, generatePot(domainEntries));
    }
    return result;
}
