/**
 * Whether the device is an Apple one (macOS, iOS, iPadOS), whose shortcuts
 * use ⌘ where the others use Ctrl: from the browser's platform, or its
 * user agent.
 */
export function isApplePlatform(platform: string): boolean {
    return /Mac|iPhone|iPad|iPod/i.test(platform);
}

/** The modifier key of shortcuts on this device: "⌘" or "Ctrl". */
export function shortcutModifier(platform: string): string {
    return isApplePlatform(platform) ? '⌘' : 'Ctrl';
}
