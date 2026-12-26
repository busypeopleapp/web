import type { ILicence } from '@busypeople/lib/licences/types';

/** What ships a package: the server, or the app running. */
export type LicenceOrigin = 'desktop' | 'server' | 'web';

/** A package of the merged list, with everything that ships it. */
export interface IListedLicence extends ILicence {
    origins: LicenceOrigin[];
}

/**
 * One list from those of each origin, sorted by name. A package that
 * several ship is there once, with all its origins, when it is the same: its
 * version, licence, text and changes. Otherwise each keeps its own entry.
 */
export function mergeLicences(
    lists: { licences: ILicence[]; origin: LicenceOrigin }[],
): IListedLicence[] {
    const merged = new Map<string, IListedLicence>();
    for (const { licences, origin } of lists) {
        for (const licence of licences) {
            const key = JSON.stringify([
                licence.name,
                // Go's versions start with a v, npm's don't.
                licence.version.replace(/^v(?=\d)/, ''),
                licence.licence,
                licence.modification,
                licence.text.trim(),
            ]);
            const known = merged.get(key);
            if (!known) {
                merged.set(key, { ...licence, origins: [origin] });
            } else if (!known.origins.includes(origin)) {
                known.origins.push(origin);
            }
        }
    }
    return [...merged.values()].sort((a, b) =>
        a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }),
    );
}

/** The licences of an SPDX expression: `MIT AND ISC` has two. */
export function licenceIds(expression: string): string[] {
    return expression
        .replace(/[()]/g, ' ')
        .split(/\s+(?:AND|OR)\s+/)
        .map((id) => id.trim())
        .filter((id) => id !== '');
}

/** The licences of a list and how many packages have each, by name. */
export function countLicences(
    licences: ILicence[],
): { count: number; id: string }[] {
    const counts = new Map<string, number>();
    for (const { licence } of licences) {
        for (const id of new Set(licenceIds(licence))) {
            counts.set(id, (counts.get(id) ?? 0) + 1);
        }
    }
    return [...counts]
        .map(([id, count]) => ({ count, id }))
        .sort((a, b) => a.id.localeCompare(b.id, 'en'));
}

/** What the user looks for in the list. */
export interface ILicenceFilter {
    /** Licences, one being enough (see `licenceIds`); none: any. */
    ids: string[];
    /** Shipped by one of these. */
    origins: LicenceOrigin[];
    /** In the name or the licence, whatever its case; blank: any. */
    query: string;
}

/** The packages of the list a filter keeps. */
export function filterLicences(
    licences: IListedLicence[],
    { ids, origins, query }: ILicenceFilter,
): IListedLicence[] {
    const wanted = query.trim().toLowerCase();
    return licences.filter(
        (l) =>
            l.origins.some((origin) => origins.includes(origin)) &&
            (ids.length === 0 ||
                licenceIds(l.licence).some((id) => ids.includes(id))) &&
            (l.name.toLowerCase().includes(wanted) ||
                l.licence.toLowerCase().includes(wanted)),
    );
}
