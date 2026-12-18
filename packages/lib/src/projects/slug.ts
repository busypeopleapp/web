/**
 * A project or project group slug, as the API checks it: lowercase letters
 * and digits in words joined by single hyphens. Empty matches too: a form
 * reports a blank slug as missing instead, with its own message.
 */
export const SLUG_OR_EMPTY = /^(?:[a-z0-9]+(?:-[a-z0-9]+)*)?$/;
