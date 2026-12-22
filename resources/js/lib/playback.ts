import type { Playback, StreamKind } from '@/lib/tv-api';

/**
 * Buffering defaults read from VLC's adaptive streaming module (3.0.24):
 * play 15s behind live, buffer up to 30s, and assume 250 KiB/s until the
 * connection has been measured.
 */
const LIVE_DELAY = 15;
const MAX_BUFFER = 30;
const START_BANDWIDTH = 250 * 1024 * 8;

/** How long a source may take to show a picture before the next is tried. */
const START_TIMEOUT = 15_000;
const MAX_RECONNECTS = 3;

type Attempt = { url: string; kind: StreamKind; relayed: boolean };

export type PlaybackEvents = {
    onPlaying: (relayed: boolean) => void;
    onFailed: () => void;
    /** The browser refused to start with sound until the viewer interacts. */
    onMuted: () => void;
};

type Engine = { destroy: () => void };

async function startEngine(
    video: HTMLVideoElement,
    { url, kind }: Attempt,
    onError: (notHls: boolean) => void,
    isCurrent: () => boolean,
): Promise<Engine> {
    const native: Engine = {
        destroy: () => {
            video.removeAttribute('src');
            video.load();
        },
    };

    if (kind === 'hls') {
        const [{ default: Hls }, { default: workerPath }] = await Promise.all([
            import('hls.js'),
            import('hls.js/dist/hls.worker.js?url'),
        ]);

        // iPhones have no Media Source support but play HLS themselves.
        if (Hls.isSupported() && isCurrent()) {
            const hls = new Hls({
                workerPath,
                liveSyncDuration: LIVE_DELAY,
                liveMaxLatencyDuration: LIVE_DELAY * 4,
                maxBufferLength: MAX_BUFFER,
                backBufferLength: MAX_BUFFER,
                abrEwmaDefaultEstimate: START_BANDWIDTH,
                capLevelToPlayerSize: true,
            });
            let lastRecovery = 0;

            hls.on(Hls.Events.ERROR, (_, data) => {
                if (!data.fatal) {
                    return;
                }

                const now = Date.now();

                if (
                    data.type === Hls.ErrorTypes.MEDIA_ERROR &&
                    now - lastRecovery > 5000
                ) {
                    lastRecovery = now;
                    hls.recoverMediaError();
                } else {
                    onError(
                        data.details ===
                            Hls.ErrorDetails.MANIFEST_PARSING_ERROR,
                    );
                }
            });
            hls.loadSource(url);
            hls.attachMedia(video);

            return hls;
        }
    } else if (kind === 'mpegts' || kind === 'flv') {
        const { default: mpegts } = await import('mpegts.js');

        if (mpegts.isSupported() && isCurrent()) {
            const player = mpegts.createPlayer(
                {
                    type: kind,
                    isLive: true,
                    url: new URL(url, location.href).href,
                },
                { enableWorker: false, liveBufferLatencyChasing: false },
            );
            player.on(mpegts.Events.ERROR, () => onError(false));
            player.attachMediaElement(video);
            player.load();

            return player;
        }
    } else if (kind === 'dash') {
        const { MediaPlayer } = await import('dashjs');

        if (isCurrent()) {
            const player = MediaPlayer().create();
            player.on('error', () => onError(false));
            player.initialize(video, url, false);

            return player;
        }
    }

    if (isCurrent()) {
        video.src = url;
        video.load();
    }

    return native;
}

/**
 * Plays a channel, trying the direct address first and then this server's
 * relay. Returns a function that stops everything.
 */
export function startPlayback(
    video: HTMLVideoElement,
    { kind, direct, relay }: Playback,
    events: PlaybackEvents,
): () => void {
    const attempts: Attempt[] = [];

    if (direct) {
        attempts.push({ url: direct, kind, relayed: false });
    }

    if (relay) {
        attempts.push({ url: relay, kind, relayed: true });
    }

    let index = 0;
    let run = 0;
    let reconnects = 0;
    let started = false;
    let stopped = false;
    let engine: Engine | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const cleanUp = () => {
        run++;
        clearTimeout(timer);
        engine?.destroy();
        engine = null;
    };

    const fail = (notHls = false) => {
        if (stopped) {
            return;
        }

        cleanUp();

        // Some links carry a raw transport stream behind an address that says
        // nothing about its format.
        if (notHls && relay && attempts.at(-1)?.kind === 'hls') {
            attempts.push({ url: relay, kind: 'mpegts', relayed: true });
        }

        if (started && reconnects < MAX_RECONNECTS) {
            // It was working, so the source is good: reconnect to the same one.
            timer = setTimeout(begin, 1000 * 2 ** reconnects++);
        } else if (!started && index < attempts.length - 1) {
            index++;
            begin();
        } else {
            stopped = true;
            removeListeners();
            events.onFailed();
        }
    };

    const begin = () => {
        const mine = ++run;
        const isCurrent = () => !stopped && mine === run;
        const attempt = attempts[index];

        if (!attempt) {
            fail();

            return;
        }

        timer = setTimeout(() => isCurrent() && fail(), START_TIMEOUT);

        startEngine(
            video,
            attempt,
            // Deferred so an engine is never destroyed inside its own callback.
            (notHls) =>
                setTimeout(() => {
                    if (isCurrent()) {
                        fail(notHls);
                    }
                }),
            isCurrent,
        )
            .then((created) => {
                if (!isCurrent()) {
                    created.destroy();

                    return;
                }

                engine = created;

                return video.play().catch((error: unknown) => {
                    if (
                        isCurrent() &&
                        error instanceof DOMException &&
                        error.name === 'NotAllowedError'
                    ) {
                        video.muted = true;
                        events.onMuted();

                        return video.play().catch(() => undefined);
                    }
                });
            })
            .catch(() => isCurrent() && fail());
    };

    const handlePlaying = () => {
        clearTimeout(timer);
        started = true;
        events.onPlaying(attempts[index].relayed);
    };

    // Only a run of steady playback earns back the reconnect allowance.
    const handleProgress = () => {
        if (started && reconnects > 0 && video.currentTime > 30) {
            reconnects = 0;
        }
    };

    const handleError = () => {
        if (video.error && video.hasAttribute('src')) {
            fail();
        }
    };

    const removeListeners = () => {
        video.removeEventListener('playing', handlePlaying);
        video.removeEventListener('timeupdate', handleProgress);
        video.removeEventListener('error', handleError);
    };

    video.addEventListener('playing', handlePlaying);
    video.addEventListener('timeupdate', handleProgress);

    // hls.js and mpegts.js report media errors themselves; this covers files
    // and iPhones, where the browser plays the address directly.
    if (kind === 'file' || !('MediaSource' in window)) {
        video.addEventListener('error', handleError);
    }

    begin();

    return () => {
        stopped = true;
        removeListeners();
        cleanUp();
    };
}
