import { csvParts } from '@busypeople/lib/files/viewer';
import type { IHighlightNode } from '@busypeople/ui/components/highlighted-text';
import { lowlight } from '@busypeople/ui/lib/rich-text-languages';

/** The columns of a CSV take these colors, in turn. */
const CSV_COLORS = 6;

const text = (value: string): IHighlightNode => ({ type: 'text', value });

/**
 * A text highlighted in a language of `textLanguage()`, as a tree; `null`
 * for a language nothing highlights.
 */
export function highlightText(
    value: string,
    language: string,
): IHighlightNode[] | null {
    if (language === 'csv') {
        return csvParts(value).map((part) =>
            part.column === null
                ? text(part.text)
                : {
                      children: [text(part.text)],
                      properties: {
                          className: [`csv-column-${part.column % CSV_COLORS}`],
                      },
                      type: 'element',
                  },
        );
    }
    if (!lowlight.registered(language)) return null;
    return lowlight.highlight(language, value).children as IHighlightNode[];
}
