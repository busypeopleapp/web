/**
 * Keeps the large regions of a mask: of the connected regions of set
 * pixels (`1`, touching by an edge), those at least `ratio` times the
 * largest. Stray patches a segmenter flips on and off go; a second person
 * stays. Returns a new mask, `1` where kept.
 *
 * @param mask - `1` for set pixels, row after row.
 * @param width - The mask's width (its height follows).
 * @param ratio - The smallest region kept, as a share of the largest.
 */
export function keepLargeRegions(
    mask: Uint8Array,
    width: number,
    ratio = 0.2,
): Uint8Array {
    const size = mask.length;
    const height = Math.floor(size / width);
    // Each pixel's region, 0 for unset ones; then each region's size.
    const region = new Int32Array(size);
    const sizes: number[] = [0];
    const stack = new Int32Array(size);
    for (let start = 0; start < size; start++) {
        if (!mask[start] || region[start]) continue;
        const id = sizes.length;
        let count = 0;
        let top = 0;
        stack[top++] = start;
        region[start] = id;
        // Without allocating: this runs on every pixel of every frame.
        const visit = (j: number) => {
            if (mask[j] && !region[j]) {
                region[j] = id;
                stack[top++] = j;
            }
        };
        while (top) {
            const i = stack[--top];
            count++;
            const x = i % width;
            if (x > 0) visit(i - 1);
            if (x < width - 1) visit(i + 1);
            if (i >= width) visit(i - width);
            if (i < (height - 1) * width) visit(i + width);
        }
        sizes.push(count);
    }
    let largest = 0;
    for (const n of sizes) if (n > largest) largest = n;
    const min = Math.max(1, largest * ratio);
    const kept = new Uint8Array(size);
    for (let i = 0; i < size; i++) {
        if (region[i] && sizes[region[i]] >= min) kept[i] = 1;
    }
    return kept;
}
