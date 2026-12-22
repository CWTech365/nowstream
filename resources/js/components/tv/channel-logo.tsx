import { useState, useSyncExternalStore } from 'react';
import type { Channel } from '@/lib/tv-api';
import { cn } from '@/lib/utils';

/**
 * Imgur answers UK visitors with a "not viewable in your region" picture
 * instead of an error. Seeing it once is enough to stop asking.
 */
const NOTICE_SIZE = { width: 336, height: 478 };
const listeners = new Set<() => void>();
let imgurBlocked = false;

function subscribe(listener: () => void) {
    listeners.add(listener);

    return () => listeners.delete(listener);
}

function isImgur(url: string) {
    return url.includes('imgur.com');
}

export function ChannelLogo({
    channel,
    className,
}: {
    channel: Channel;
    className?: string;
}) {
    const [broken, setBroken] = useState<string[]>([]);
    const [shown, setShown] = useState<string | null>(null);
    const skipImgur = useSyncExternalStore(
        subscribe,
        () => imgurBlocked,
        () => false,
    );
    const url = [channel.logo, channel.fallbackLogo].find(
        (candidate) =>
            candidate &&
            !broken.includes(candidate) &&
            !(skipImgur && isImgur(candidate)),
    );

    return (
        <span
            className={cn(
                'relative flex shrink-0 items-center justify-center overflow-hidden rounded-md bg-logo-tile p-1',
                className,
            )}
        >
            {(!url || shown !== url) && (
                <span
                    aria-hidden
                    className="absolute truncate text-xs font-semibold text-black/70"
                >
                    {channel.name
                        .split(/\s+/)
                        .slice(0, 3)
                        .map((word) => [...word][0])
                        .join('')
                        .toUpperCase()}
                </span>
            )}
            {url && (
                <img
                    key={url}
                    src={url}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    // Several image hosts refuse requests that name another site.
                    referrerPolicy="no-referrer"
                    onLoad={({ currentTarget: image }) => {
                        if (
                            isImgur(url) &&
                            image.naturalWidth === NOTICE_SIZE.width &&
                            image.naturalHeight === NOTICE_SIZE.height
                        ) {
                            imgurBlocked = true;
                            listeners.forEach((listener) => listener());
                        } else {
                            setShown(url);
                        }
                    }}
                    onError={() => setBroken((urls) => [...urls, url])}
                    className={cn(
                        // The edge keeps white logos visible on the light tile.
                        'max-h-full max-w-full object-contain drop-shadow-[0_0_1px_rgb(2_13_30/0.75)]',
                        shown !== url && 'opacity-0',
                    )}
                />
            )}
        </span>
    );
}
