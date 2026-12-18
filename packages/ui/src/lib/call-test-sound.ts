/**
 * Plays a short chime on a speaker (none: the default), to check it works.
 * Resolves once it has played.
 */
export async function playTestSound(speaker?: string): Promise<void> {
    const context = new AudioContext();
    const out = context.createMediaStreamDestination();
    const gain = context.createGain();
    gain.connect(out);
    // Two soft notes, rising.
    const now = context.currentTime;
    for (const [frequency, start] of [
        [660, 0],
        [880, 0.25],
    ] as const) {
        const tone = context.createOscillator();
        tone.type = 'sine';
        tone.frequency.value = frequency;
        tone.connect(gain);
        tone.start(now + start);
        tone.stop(now + start + 0.4);
    }
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.3, now + 0.05);
    gain.gain.setValueAtTime(0.3, now + 0.55);
    gain.gain.linearRampToValueAtTime(0, now + 0.65);

    // Through an element, the only way to choose the speaker.
    const audio = new Audio() as HTMLAudioElement & {
        setSinkId?: (id: string) => Promise<void>;
    };
    audio.srcObject = out.stream;
    await audio.setSinkId?.(speaker ?? '').catch(() => undefined);
    await audio.play().catch(() => undefined);
    await new Promise((resolve) => setTimeout(resolve, 800));
    audio.pause();
    audio.srcObject = null;
    await context.close();
}
