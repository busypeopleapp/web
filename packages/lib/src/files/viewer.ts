/** How the viewer shows a file. */
export type ViewerKind = 'audio' | 'image' | 'pdf' | 'text' | 'video';

/** A text, as much of it as the viewer shows. */
export interface IViewedText {
    /** Only its beginning. */
    cut: boolean;
    text: string;
}

/** A piece of a CSV: what a column holds, or what separates them. */
export interface ICSVPart {
    /** The column, from 0; `null` for a separator or a line break. */
    column: null | number;
    text: string;
}

/** Most of a text the viewer shows, in bytes. */
export const TEXT_SHOWN_BYTES = 512 * 1024;

/** Images every browser shows. */
const IMAGES = new Set([
    'image/avif',
    'image/bmp',
    'image/gif',
    'image/jpeg',
    'image/png',
    'image/svg+xml',
    'image/vnd.microsoft.icon',
    'image/webp',
    'image/x-icon',
    'image/x-ms-bmp',
]);

/** Types of no use: the name says more. */
const UNKNOWN = new Set([
    '',
    'application/octet-stream',
    'binary/octet-stream',
]);

/** What a file of an unknown type is, by its extension, but texts. */
const KINDS: Readonly<Record<string, ViewerKind>> = {
    bmp: 'image',
    ico: 'image',
    pdf: 'pdf',
    svg: 'image',
};

/**
 * Extensions of text files, with the language to highlight them in (a name
 * highlight.js knows, or `csv`), none for a plain one.
 */
const TEXTS: Readonly<Record<string, null | string>> = {
    bash: 'bash',
    c: 'c',
    cc: 'cpp',
    cfg: 'ini',
    cjs: 'javascript',
    conf: 'ini',
    cpp: 'cpp',
    cs: 'csharp',
    css: 'css',
    csv: 'csv',
    cts: 'typescript',
    diff: 'diff',
    env: 'ini',
    geojson: 'json',
    go: 'go',
    gql: 'graphql',
    graphql: 'graphql',
    h: 'c',
    hpp: 'cpp',
    htm: 'xml',
    html: 'xml',
    ics: null,
    ini: 'ini',
    java: 'java',
    js: 'javascript',
    json: 'json',
    jsonl: 'json',
    jsx: 'javascript',
    kt: 'kotlin',
    kts: 'kotlin',
    less: 'less',
    log: null,
    lua: 'lua',
    m: 'objectivec',
    markdown: 'markdown',
    md: 'markdown',
    mjs: 'javascript',
    mk: 'makefile',
    mts: 'typescript',
    ndjson: 'json',
    patch: 'diff',
    php: 'php',
    pl: 'perl',
    properties: 'ini',
    py: 'python',
    r: 'r',
    rb: 'ruby',
    rs: 'rust',
    scss: 'scss',
    sh: 'bash',
    sql: 'sql',
    srt: null,
    svelte: 'xml',
    swift: 'swift',
    toml: 'ini',
    ts: 'typescript',
    tsv: 'csv',
    tsx: 'typescript',
    txt: null,
    vb: 'vbnet',
    vcf: null,
    vtt: null,
    vue: 'xml',
    xml: 'xml',
    xsd: 'xml',
    xsl: 'xml',
    yaml: 'yaml',
    yml: 'yaml',
    zsh: 'bash',
};

/** The language of text types, for a name without a known extension. */
const TYPES: Readonly<Record<string, null | string>> = {
    'application/graphql': 'graphql',
    'application/javascript': 'javascript',
    'application/json': 'json',
    'application/sql': 'sql',
    'application/toml': 'ini',
    'application/x-httpd-php': 'php',
    'application/x-javascript': 'javascript',
    'application/x-ndjson': 'json',
    'application/x-sh': 'bash',
    'application/x-yaml': 'yaml',
    'application/xml': 'xml',
    'application/yaml': 'yaml',
    'text/css': 'css',
    'text/csv': 'csv',
    'text/html': 'xml',
    'text/javascript': 'javascript',
    'text/markdown': 'markdown',
    'text/tab-separated-values': 'csv',
    'text/x-python': 'python',
    'text/xml': 'xml',
    'text/yaml': 'yaml',
};

/** The separators a CSV may use: the most frequent of its first line. */
const SEPARATORS = [',', ';', '\t', '|'];

/** A media type without its parameters (`; charset=utf-8`). */
function baseType(mimeType: string): string {
    return mimeType.split(';', 1)[0].trim().toLowerCase();
}

function extension(name: string): string {
    return /\.([^./\\]+)$/.exec(name)?.[1].toLowerCase() ?? '';
}

/**
 * How the viewer shows a file, `null` when it can't. The type decides, and
 * the name when the type says nothing: browsers don't know those of most
 * source files, or take them for something else (`.ts` for a video).
 */
export function viewerKind(mimeType: string, name: string): null | ViewerKind {
    const type = baseType(mimeType);
    const ext = extension(name);
    const named = Object.hasOwn(TEXTS, ext);
    if (type === 'application/pdf') return 'pdf';
    if (IMAGES.has(type)) return 'image';
    if (type === 'video/mp2t' && named) return 'text';
    if (type.startsWith('video/')) return 'video';
    if (type.startsWith('audio/')) return 'audio';
    // Text, but nothing anyone reads as it is.
    if (type === 'text/rtf') return null;
    if (
        type.startsWith('text/') ||
        Object.hasOwn(TYPES, type) ||
        /^application\/.+\+(json|xml)$/.test(type)
    ) {
        return 'text';
    }
    if (UNKNOWN.has(type) && Object.hasOwn(KINDS, ext)) return KINDS[ext];
    return named && (UNKNOWN.has(type) || type.startsWith('application/'))
        ? 'text'
        : null;
}

/** Whether an image is an SVG, which browsers only show with its type. */
export function isSVG(mimeType: string, name: string): boolean {
    const type = baseType(mimeType);
    return (
        type === 'image/svg+xml' ||
        (UNKNOWN.has(type) && extension(name) === 'svg')
    );
}

/**
 * The language to highlight a text in: a name highlight.js knows, or `csv`;
 * `null` for a plain text.
 */
export function textLanguage(mimeType: string, name: string): null | string {
    const ext = extension(name);
    if (Object.hasOwn(TEXTS, ext)) return TEXTS[ext];
    const type = baseType(mimeType);
    if (Object.hasOwn(TYPES, type)) return TYPES[type];
    return type.endsWith('+json')
        ? 'json'
        : type.endsWith('+xml')
          ? 'xml'
          : null;
}

/**
 * Reads a text as UTF-8, its first bytes only when it is long, cut between
 * two characters; `null` when it isn't a text.
 */
export async function readText(
    file: Blob,
    max = TEXT_SHOWN_BYTES,
): Promise<IViewedText | null> {
    const cut = file.size > max;
    const bytes = await file.slice(0, max).arrayBuffer();
    // `stream`: the character cut in two at the end is left out.
    const text = new TextDecoder().decode(bytes, { stream: cut });
    return text.includes('\0') ? null : { cut, text };
}

/** The columns of a CSV, quotes and separators kept: all of its text. */
export function csvParts(text: string): ICSVPart[] {
    const first = text.split('\n', 1)[0];
    const count = (separator: string) => first.split(separator).length;
    const separator = SEPARATORS.reduce((a, b) =>
        count(b) > count(a) ? b : a,
    );
    const parts: ICSVPart[] = [];
    let column = 0;
    let from = 0;
    let quoted = false;
    const end = (to: number) => {
        if (to > from) parts.push({ column, text: text.slice(from, to) });
    };
    for (let i = 0; i < text.length; i++) {
        const char = text[i];
        // A doubled quote, in a quoted value, closes it and opens it again.
        if (char === '"' && (quoted || i === from)) quoted = !quoted;
        else if (char === '"' && text[i - 1] === '"') quoted = !quoted;
        if (quoted || (char !== separator && char !== '\n')) continue;
        end(i);
        parts.push({ column: null, text: char });
        from = i + 1;
        column = char === '\n' ? 0 : column + 1;
    }
    end(text.length);
    return parts;
}
