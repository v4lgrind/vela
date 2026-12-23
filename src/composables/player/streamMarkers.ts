/**
 * Intro and credits in the time of the stream: a transcoded stream resumed by
 * the server starts at the resume point ([offsetMs]). -1 = none.
 */
export function toStreamMarkers(intro: { startMs: number; endMs: number } | null, creditsStartMs: number, offsetMs: number) {
    const hasIntro = intro !== null && intro.endMs > offsetMs;
    return {
        introStartMs: hasIntro ? Math.max(0, Math.floor(intro.startMs - offsetMs)) : -1,
        introEndMs: hasIntro ? Math.floor(intro.endMs - offsetMs) : -1,
        creditsStartMs: creditsStartMs < 0 ? -1 : Math.max(0, Math.floor(creditsStartMs - offsetMs)),
    };
}
