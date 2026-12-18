const BROWSERS: [RegExp, string][] = [
    [/Edg\//, 'Edge'],
    [/OPR\/|Opera/, 'Opera'],
    [/Firefox\//, 'Firefox'],
    [/Chrome\/|CriOS\//, 'Chrome'],
    [/Safari\//, 'Safari'],
];

const SYSTEMS: [RegExp, string][] = [
    [/iPhone/, 'iPhone'],
    [/iPad/, 'iPad'],
    [/Android/, 'Android'],
    [/Mac OS X|Macintosh/, 'macOS'],
    [/Windows/, 'Windows'],
    [/CrOS/, 'ChromeOS'],
    [/Linux/, 'Linux'],
];

/**
 * A browser's name, from its user agent ("Firefox on macOS"): to name a
 * device, or tell trusted browsers apart. Product names: not translated.
 *
 * @param userAgent - The user agent.
 */
export function browserName(userAgent: string): string {
    const browser = BROWSERS.find(([re]) => re.test(userAgent))?.[1];
    const system = SYSTEMS.find(([re]) => re.test(userAgent))?.[1];
    if (browser && system) return `${browser} on ${system}`;
    return browser ?? system ?? 'Browser';
}
