/** The most domains a list setting takes (the server's limit). */
export const MAX_DOMAINS = 100;

/**
 * The domains of a list setting's value, domain names separated by commas
 * (`format: "domains"`): trimmed, empty ones left out. An empty value is an
 * empty list.
 *
 * @param value - The setting's value.
 */
export function parseDomains(value: null | string | undefined): string[] {
    return splitDomains(value ?? '');
}

/**
 * A list of domains as a setting's value: joined with commas. An empty
 * list is `""` (every domain allowed).
 *
 * @param domains - The domains.
 */
export function joinDomains(domains: readonly string[]): string {
    return domains.join(',');
}

/**
 * The domains typed or pasted at once: split on commas, spaces and line
 * breaks, lowercased, each without a leading `@` (an address's domain part,
 * as people often type it), empty ones left out. The server checks them and
 * converts IDN to punycode.
 *
 * @param text - What was typed or pasted.
 */
export function splitDomains(text: string): string[] {
    return text
        .split(/[\s,;]+/)
        .map((d) => d.trim().replace(/^@+/, '').toLowerCase())
        .filter((d) => d !== '');
}

/**
 * `added` appended to `domains`, each once, up to `max`.
 *
 * @param domains - The current list.
 * @param added   - The domains to add.
 * @param max     - The most domains the list takes.
 */
export function addDomains(
    domains: readonly string[],
    added: readonly string[],
    max = MAX_DOMAINS,
): string[] {
    const next = [...domains];
    for (const domain of added) {
        if (next.length >= max) break;
        if (!next.includes(domain)) next.push(domain);
    }
    return next;
}
