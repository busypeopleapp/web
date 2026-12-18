/**
 * A ringtone played by the browser (two short tones, then a pause, over
 * and over), with nothing to download. Returns the function that stops
 * it. Silent where audio can't start (no user gesture yet). `volume`:
 * the notifications volume, 0 to 1.
 */
export function playRingtone(volume = 1): () => void {
    let ctx: AudioContext;
    try {
        ctx = new AudioContext();
    } catch {
        return () => undefined;
    }
    const ring = () => {
        const now = ctx.currentTime;
        for (const at of [0, 0.4]) {
            const tone = ctx.createOscillator();
            const gain = ctx.createGain();
            tone.frequency.value = 480;
            gain.gain.setValueAtTime(0, now + at);
            gain.gain.linearRampToValueAtTime(0.25 * volume, now + at + 0.02);
            gain.gain.setValueAtTime(0.25 * volume, now + at + 0.28);
            gain.gain.linearRampToValueAtTime(0, now + at + 0.3);
            tone.connect(gain).connect(ctx.destination);
            tone.start(now + at);
            tone.stop(now + at + 0.32);
        }
    };
    ring();
    const timer = setInterval(ring, 2_000);
    return () => {
        clearInterval(timer);
        void ctx.close();
    };
}
