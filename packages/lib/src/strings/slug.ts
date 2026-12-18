import { slugify as translitSlugify } from 'transliteration';

/**
 * Converts a string to a slug.
 * @param str           - String to convert to slug.
 */
export function slugify(str: string): string {
    return translitSlugify(str);
}
