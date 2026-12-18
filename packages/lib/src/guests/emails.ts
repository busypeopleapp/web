/**
 * The addresses typed or pasted at once: split on commas, semicolons,
 * spaces and line breaks, lowercased, each once.
 */
export function splitEmails(text: string): string[] {
    return [
        ...new Set(
            text
                .split(/[\s,;]+/)
                .filter((e) => e !== '')
                .map((e) => e.toLowerCase()),
        ),
    ];
}
