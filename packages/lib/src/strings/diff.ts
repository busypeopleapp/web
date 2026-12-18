/** A piece of a text compared with another: kept, added or removed. */
export interface IDiffPart {
    kind: 'added' | 'removed' | 'same';
    text: string;
}

/** Words and the spaces after them, so the parts join back into the text. */
function words(text: string): string[] {
    return text.match(/\S+\s*|\s+/g) ?? [];
}

/**
 * What changed from one text to the next, word by word (the longest common
 * run kept): removed words of `before`, added words of `after`, the rest
 * kept. Neighbouring parts of the same kind are joined.
 */
export function diffWords(before: string, after: string): IDiffPart[] {
    const a = words(before);
    const b = words(after);
    // lengths[i][j]: the longest common run of a[i..] and b[j..].
    const lengths = Array.from({ length: a.length + 1 }, () =>
        new Array<number>(b.length + 1).fill(0),
    );
    for (let i = a.length - 1; i >= 0; i -= 1) {
        for (let j = b.length - 1; j >= 0; j -= 1) {
            lengths[i][j] =
                a[i].trim() === b[j].trim()
                    ? lengths[i + 1][j + 1] + 1
                    : Math.max(lengths[i + 1][j], lengths[i][j + 1]);
        }
    }
    const parts: IDiffPart[] = [];
    const push = (kind: IDiffPart['kind'], text: string) => {
        const last = parts.at(-1);
        if (last?.kind === kind) last.text += text;
        else parts.push({ kind, text });
    };
    let i = 0;
    let j = 0;
    while (i < a.length && j < b.length) {
        if (a[i].trim() === b[j].trim()) {
            push('same', b[j]);
            i += 1;
            j += 1;
        } else if (lengths[i + 1][j] >= lengths[i][j + 1]) {
            push('removed', a[i]);
            i += 1;
        } else {
            push('added', b[j]);
            j += 1;
        }
    }
    for (; i < a.length; i += 1) push('removed', a[i]);
    for (; j < b.length; j += 1) push('added', b[j]);
    return parts;
}
