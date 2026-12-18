/** Whether two lists hold the same ids, in any order. */
export function sameIds(a: string[], b: string[]): boolean {
    if (a.length !== b.length) return false;
    const set = new Set(a);
    return b.every((id) => set.has(id));
}
