/**
 * Where a read key is kept, among a chat's: by its group's generation (a
 * group restarted when nobody was left to add devices) and its epoch. The
 * first generation's keys are by epoch alone (`"4"`), as before there were
 * generations; later ones `"<generation>:<epoch>"`.
 */
export function epochKey(generation: number, epoch: number): string {
    return generation > 0 ? `${generation}:${epoch}` : String(epoch);
}

/** The generation and epoch of a key from `epochKey`; null if not one. */
export function parseEpochKey(
    key: string,
): null | { epoch: number; generation: number } {
    const match = /^(?:(\d+):)?(\d+)$/.exec(key);
    if (!match) return null;
    return {
        epoch: Number(match[2]),
        generation: match[1] ? Number(match[1]) : 0,
    };
}
