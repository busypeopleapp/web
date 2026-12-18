/** The kinds of callout, each with its colour. */
export const CALLOUT_VARIANTS = [
    'info',
    'tip',
    'warning',
    'danger',
    'success',
    'neutral',
] as const;
export type CalloutVariant = (typeof CALLOUT_VARIANTS)[number];

/** The emoji a callout of each kind starts with. */
export const CALLOUT_EMOJI: Record<CalloutVariant, string> = {
    danger: '🚨',
    info: 'ℹ️',
    neutral: '📝',
    success: '✅',
    tip: '💡',
    warning: '⚠️',
};

/**
 * The emoji after a change of kind: the new kind's, when the callout had
 * the old kind's; else what the user chose (another one, or none).
 */
export function calloutEmojiFor(
    emoji: null | string,
    from: CalloutVariant,
    to: CalloutVariant,
): null | string {
    return emoji === CALLOUT_EMOJI[from] ? CALLOUT_EMOJI[to] : emoji;
}
