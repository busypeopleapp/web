/** The largest file imported, as the server takes it (1 MiB). */
export const IMPORT_MAX_BYTES = 1024 * 1024;

/** The files a page is imported from, as a file input accepts them. */
export const IMPORT_ACCEPT = '.md,.markdown,.html,.htm,text/markdown,text/html';

/** What a file is imported as: from its name's extension, else its type. */
export function importFormat(file: {
    name: string;
    type?: string;
}): 'html' | 'markdown' | null {
    const extension = file.name.toLowerCase().match(/\.([a-z]+)$/)?.[1];
    if (extension === 'md' || extension === 'markdown') return 'markdown';
    if (extension === 'html' || extension === 'htm') return 'html';
    if (file.type === 'text/markdown') return 'markdown';
    if (file.type === 'text/html') return 'html';
    return null;
}

/** A text's size as sent (UTF-8), to check against `IMPORT_MAX_BYTES`. */
export function utf8Bytes(text: string): number {
    return new TextEncoder().encode(text).length;
}

/**
 * Whether a source shows images from outside: they become links once
 * imported, to be uploaded again into the page (a BusyPeople export's own
 * files come back as images).
 */
export function hasImages(
    format: 'html' | 'markdown',
    content: string,
): boolean {
    return format === 'html'
        ? /<img\b/i.test(content)
        : // BusyPeople's own files import back as images.
          /!\[[^\]]*\]\((?!\s*x-busypeople:)/.test(content) ||
              /<img\b/i.test(content);
}

/**
 * What pasted text most likely is: HTML when it starts with markup (a
 * doctype or a usual block element), Markdown else.
 */
export function guessFormat(text: string): 'html' | 'markdown' {
    return /^\s*<(!doctype|html|head|body|div|p|h[1-6]|ul|ol|table|section|article|main|span|br|blockquote|pre)\b/i.test(
        text,
    )
        ? 'html'
        : 'markdown';
}
