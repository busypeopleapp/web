/**
 * Calls `callback` whenever the page comes back: shown again
 * (`visibilitychange`), resumed after being frozen (`resume`, on phones),
 * restored from the back/forward cache (`pageshow`) or back online
 * (`online`). Connections and requests made before may be dead by then.
 * Returns a function that stops listening.
 *
 * @param callback - Called with the event that brought the page back.
 */
export function onPageBack(callback: (type: string) => void): () => void {
    const onVisibility = () => {
        if (document.visibilityState === 'visible') callback('visible');
    };
    const onResume = () => callback('resume');
    const onPageShow = (event: PageTransitionEvent) => {
        // A first load shows the page too: only a restore is a return.
        if (event.persisted) callback('pageshow');
    };
    const onOnline = () => callback('online');
    document.addEventListener('visibilitychange', onVisibility);
    document.addEventListener('resume', onResume);
    window.addEventListener('pageshow', onPageShow);
    window.addEventListener('online', onOnline);
    return () => {
        document.removeEventListener('visibilitychange', onVisibility);
        document.removeEventListener('resume', onResume);
        window.removeEventListener('pageshow', onPageShow);
        window.removeEventListener('online', onOnline);
    };
}
