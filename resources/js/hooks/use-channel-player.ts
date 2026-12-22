import { useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { startPlayback } from '@/lib/playback';
import { fetchPlayback, reportPlayback } from '@/lib/tv-api';
import type { Channel } from '@/lib/tv-api';

export type PlayerStatus = 'idle' | 'loading' | 'playing' | 'failed';

/** Plays `channel` in the given video element whenever it changes. */
export function useChannelPlayer(
    videoRef: RefObject<HTMLVideoElement | null>,
    channel: Channel | null,
    onMuted: () => void,
) {
    // Tagged with the request it belongs to, so a new channel reads as
    // "loading" at once without resetting state from an effect.
    const [result, setResult] = useState<{
        key: string;
        status: PlayerStatus;
    }>({ key: '', status: 'idle' });
    const [retries, setRetries] = useState(0);
    const mutedHandler = useRef(onMuted);
    const id = channel?.id ?? null;
    const key = `${id}:${retries}`;

    useEffect(() => {
        mutedHandler.current = onMuted;
    });

    useEffect(() => {
        const video = videoRef.current;

        if (id === null || !video) {
            return;
        }

        const controller = new AbortController();
        let stop: (() => void) | undefined;
        let reported = false;

        fetchPlayback(id, controller.signal)
            .then((playback) => {
                if (controller.signal.aborted) {
                    return;
                }

                stop = startPlayback(video, playback, {
                    onPlaying: (relayed) => {
                        setResult({ key, status: 'playing' });

                        if (!reported) {
                            reported = true;
                            void reportPlayback(id, true, relayed);
                        }
                    },
                    onFailed: () => {
                        setResult({ key, status: 'failed' });
                        void reportPlayback(id, false, false);
                    },
                    onMuted: () => mutedHandler.current(),
                });
            })
            .catch(() => {
                if (!controller.signal.aborted) {
                    setResult({ key, status: 'failed' });
                }
            });

        return () => {
            controller.abort();
            stop?.();
        };
    }, [id, key, videoRef]);

    const status: PlayerStatus =
        id === null ? 'idle' : result.key === key ? result.status : 'loading';

    return { status, retry: () => setRetries((count) => count + 1) };
}
