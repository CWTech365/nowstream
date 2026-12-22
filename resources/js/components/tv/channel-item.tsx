import { Ban, Heart, Play } from 'lucide-react';
import { ChannelLogo } from '@/components/tv/channel-logo';
import type { Layout } from '@/lib/layout';
import { describeChannel } from '@/lib/tv-api';
import type { Channel } from '@/lib/tv-api';
import { cn } from '@/lib/utils';

/** One channel in the guide, as a row or as a tile. */
export function ChannelItem({
    channel,
    playing,
    style,
    show,
    onPlay,
    onFavourite,
}: {
    channel: Channel;
    playing: boolean;
    style: Layout['channels'];
    show: Layout['show'];
    onPlay: (channel: Channel) => void;
    onFavourite: (channel: Channel) => void;
}) {
    const grid = style === 'grid';
    const compact = style === 'compact';
    const quiet = 'text-muted-foreground group-focus-visible:text-inherit';
    const details = describeChannel(channel);

    const number = show.numbers && (
        <span
            className={cn(
                'shrink-0 text-sm tabular-nums',
                !grid && 'w-12',
                quiet,
            )}
        >
            {channel.number}
        </span>
    );
    const watching = playing && (
        <span className="flex shrink-0 items-center gap-1 text-sm font-semibold text-channel-playing group-focus-visible:text-inherit">
            <Play aria-hidden className="size-3.5 fill-current" />
            <span className={grid ? 'sr-only' : 'sr-only sm:not-sr-only'}>
                Watching
            </span>
        </span>
    );
    const name = (
        <span
            className={cn(
                'truncate font-medium',
                compact ? 'max-w-full shrink-0 text-sm' : 'block',
                channel.failed &&
                    'text-channel-unavailable group-focus-visible:text-inherit',
            )}
        >
            {channel.name}
        </span>
    );
    // Off air is always worth saying, even with the details turned off.
    const description = (show.details || channel.failed) && (
        <span
            className={cn(
                'flex min-w-0 items-center gap-1 text-xs group-focus-visible:text-inherit',
                channel.failed
                    ? 'text-channel-unavailable'
                    : 'text-muted-foreground',
            )}
        >
            {channel.failed && <Ban aria-hidden className="size-3 shrink-0" />}
            <span className="truncate">
                {[
                    channel.failed && 'Off air last time',
                    show.details && details,
                ]
                    .filter(Boolean)
                    .join('. ')}
            </span>
        </span>
    );

    return (
        <li
            className={cn(
                'group/item relative [content-visibility:auto]',
                grid
                    ? '[contain-intrinsic-size:auto_9rem]'
                    : 'flex border-b border-border/60',
                style === 'list' && '[contain-intrinsic-size:auto_3.5rem]',
                compact && '[contain-intrinsic-size:auto_2.25rem]',
            )}
        >
            <button
                type="button"
                data-row
                aria-current={playing}
                onClick={() => onPlay(channel)}
                className={cn(
                    'group flex min-w-0 rounded-md text-left outline-none hover:bg-accent/60 focus-visible:bg-channel-focus focus-visible:text-channel-focus-foreground focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-inset',
                    grid
                        ? 'w-full flex-col gap-2 bg-card p-2'
                        : 'flex-1 items-center gap-3 px-3',
                    style === 'list' && 'h-14',
                    compact && 'h-9',
                    playing &&
                        (grid
                            ? 'shadow-[inset_0_0_0_2px_var(--channel-playing)]'
                            : 'shadow-[inset_4px_0_var(--channel-playing)]'),
                )}
            >
                {grid ? (
                    <>
                        <ChannelLogo
                            channel={channel}
                            className="h-20 w-full p-2"
                        />
                        <span className="w-full min-w-0 pr-7">
                            <span className="flex items-center gap-1.5">
                                {number}
                                <span className="min-w-0 flex-1">{name}</span>
                                {watching}
                            </span>
                            {description}
                        </span>
                    </>
                ) : (
                    <>
                        {number}
                        {show.logos && (
                            <ChannelLogo
                                channel={channel}
                                className={
                                    compact ? 'h-7 w-10 p-0.5' : 'h-10 w-14'
                                }
                            />
                        )}
                        <span
                            className={cn(
                                'min-w-0 flex-1',
                                compact && 'flex items-center gap-3',
                            )}
                        >
                            {name}
                            {description}
                        </span>
                        {watching}
                    </>
                )}
            </button>
            <button
                type="button"
                data-favourite
                aria-pressed={channel.favourite}
                aria-label={`Favourite ${channel.name}`}
                onClick={() => onFavourite(channel)}
                className={cn(
                    'group flex shrink-0 items-center justify-center rounded-md outline-none hover:bg-accent/60 focus-visible:bg-channel-focus focus-visible:text-channel-focus-foreground',
                    grid ? 'absolute right-1 bottom-2 size-8' : 'w-12',
                )}
            >
                <Heart
                    className={cn(
                        'size-4 group-focus-visible:text-inherit',
                        grid &&
                            'group-has-[[data-row]:focus-visible]/item:text-channel-focus-foreground',
                        channel.favourite
                            ? 'fill-current text-favourite'
                            : 'text-muted-foreground',
                    )}
                />
            </button>
        </li>
    );
}
