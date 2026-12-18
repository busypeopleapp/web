/**
 * Whether this is a computer's browser: not a phone, tablet or TV (an iPad
 * says it's a Mac, but has no fine pointer). Camera effects and screen
 * sharing are offered on computers only.
 */
export function isDesktop(): boolean {
    if (typeof navigator === 'undefined') return false;
    if (
        /Mobi|Android|iPhone|iPad|iPod|TV|SmartTV|CrKey/i.test(
            navigator.userAgent,
        )
    ) {
        return false;
    }
    return (
        typeof matchMedia !== 'function' ||
        matchMedia('(any-pointer: fine)').matches
    );
}
