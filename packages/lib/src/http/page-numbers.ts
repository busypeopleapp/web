/** Numbers kept on each side of the current page. */
const AROUND = 1;

/**
 * The page numbers to offer: the first, the last, and the current one with
 * its neighbours. `null` stands for the pages left out, never for a single
 * one: its number takes no more room.
 *
 * @param current - The page shown, from 1.
 * @param count   - How many pages there are.
 */
export function pageNumbers(current: number, count: number): (null | number)[] {
    const numbers: (null | number)[] = [];
    let last = 0;
    for (let page = 1; page <= count; page++) {
        const kept =
            page === 1 || page === count || Math.abs(page - current) <= AROUND;
        if (!kept) continue;
        if (page - last === 2) numbers.push(page - 1);
        else if (page - last > 2) numbers.push(null);
        numbers.push(page);
        last = page;
    }
    return numbers;
}
