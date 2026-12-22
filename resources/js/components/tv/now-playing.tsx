import { ChannelLogo } from '@/components/tv/channel-logo';
import type { Layout } from '@/lib/layout';
import { describeChannel } from '@/lib/tv-api';
import type { Channel } from '@/lib/tv-api';
import { cn } from '@/lib/utils';

/** Beside the small picture: what is on, and a quick way back to the others. */
export function NowPlaying({
    channel,
    recent,
    preview,
    onPlay,
}: {
    channel: Channel;
    recent: Channel[];
    preview: Layout['preview'];
    onPlay: (channel: Channel) => void;
}) {
    return (
        <aside
            aria-label="Now watching"
            className={cn(
                'absolute z-10 flex flex-col gap-3 overflow-y-auto text-sm',
                preview === 'top'
                    ? 'top-4 right-4 left-[calc(38dvh*16/9+2.5rem)] h-[38dvh]'
                    : 'top-[calc(34vw*9/16+1.75rem)] bottom-4 w-[34%]',
                preview === 'right' && 'right-4',
                preview === 'left' && 'left-4',
            )}
        >
            <div>
                <p className="truncate text-lg font-semibold">{channel.name}</p>
                <p className="text-muted-foreground">
                    Channel {channel.number}, {describeChannel(channel)}
                </p>
            </div>
            {recent.length > 0 && (
                <section aria-label="Recently watched" className="space-y-1">
                    <h2 className="font-semibold">Recently watched</h2>
                    <ul className={cn(preview === 'top' && 'lg:columns-2')}>
                        {recent.map((other) => (
                            <li key={other.id} className="break-inside-avoid">
                                <button
                                    type="button"
                                    data-recent
                                    onClick={() => onPlay(other)}
                                    className="flex h-11 w-full items-center gap-3 rounded-md px-2 text-left outline-none hover:bg-accent/60 focus-visible:bg-channel-focus focus-visible:text-channel-focus-foreground"
                                >
                                    <ChannelLogo
                                        channel={other}
                                        className="h-8 w-11"
                                    />
                                    <span className="truncate">
                                        {other.name}
                                    </span>
                                </button>
                            </li>
                        ))}
                    </ul>
                </section>
            )}
            <p className="mt-auto text-xs text-muted-foreground">
                Arrows to browse, Enter to watch, Esc for full picture, numbers
                to tune
            </p>
        </aside>
    );
}
