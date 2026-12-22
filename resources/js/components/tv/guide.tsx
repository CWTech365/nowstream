import { Clock, Heart, LayoutGrid, Search, Settings } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';
import { Brand } from '@/components/tv/brand';
import { ChannelLogo } from '@/components/tv/channel-logo';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { countryName, describeChannel } from '@/lib/tv-api';
import type { Channel, Filters, Guide as GuideData } from '@/lib/tv-api';
import { cn } from '@/lib/utils';

type Props = {
    guide: GuideData | null;
    filters: Filters;
    onFilter: (change: Partial<Filters>) => void;
    channels: Channel[];
    loading: boolean;
    failed: boolean;
    hasMore: boolean;
    onMore: () => void;
    current: Channel | null;
    onPlay: (channel: Channel) => void;
    onFavourite: (channel: Channel) => void;
    onSettings: () => void;
};

const plainFilters = { q: '', category: '', list: '' } as const;

function WallClock() {
    const [now, setNow] = useState(() => new Date());

    useEffect(() => {
        const timer = setInterval(() => setNow(new Date()), 10_000);

        return () => clearInterval(timer);
    }, []);

    return (
        <time className="text-lg font-medium tabular-nums">
            {now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
        </time>
    );
}

function CategoryButton({
    active,
    onClick,
    total,
    icon,
    children,
}: {
    active: boolean;
    onClick: () => void;
    total?: number;
    icon?: ReactNode;
    children: ReactNode;
}) {
    return (
        <button
            type="button"
            data-category
            aria-pressed={active}
            onClick={onClick}
            className={cn(
                'flex shrink-0 items-center gap-2 rounded-md px-3 py-2 text-left text-sm whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-amber-300 [&_svg]:size-4',
                active
                    ? 'bg-amber-300 font-semibold text-slate-950'
                    : 'text-sky-50 hover:bg-white/10',
            )}
        >
            {icon}
            {children}
            {total !== undefined && (
                <span
                    className={cn(
                        'ml-auto hidden text-xs tabular-nums md:inline',
                        active ? 'text-slate-800' : 'text-sky-200/70',
                    )}
                >
                    {total.toLocaleString()}
                </span>
            )}
        </button>
    );
}

export function Guide({
    guide,
    filters,
    onFilter,
    channels,
    loading,
    failed,
    hasMore,
    onMore,
    current,
    onPlay,
    onFavourite,
    onSettings,
}: Props) {
    const root = useRef<HTMLDivElement>(null);
    const sentinel = useRef<HTMLDivElement>(null);
    const loadMore = useRef(onMore);

    useEffect(() => {
        loadMore.current = onMore;
    });

    useEffect(() => {
        if (!sentinel.current || !hasMore) {
            return;
        }

        const observer = new IntersectionObserver(
            ([entry]) => entry.isIntersecting && loadMore.current(),
            { rootMargin: '600px' },
        );
        observer.observe(sentinel.current);

        return () => observer.disconnect();
    }, [hasMore, channels.length]);

    // Opening the guide lands on what you are watching, ready for the arrows.
    useEffect(() => {
        const row = root.current?.querySelector<HTMLElement>(
            '[data-row][aria-current=true]',
        );
        row?.focus({ preventScroll: true });
        row?.scrollIntoView({ block: 'center' });
    }, []);

    const moveFocus = (event: KeyboardEvent<HTMLDivElement>) => {
        const target = event.target as HTMLElement;

        if (target.matches('input, select') && event.key !== 'ArrowDown') {
            return;
        }

        if (target.matches('select')) {
            return;
        }

        const all = (selector: string) => [
            ...(root.current?.querySelectorAll<HTMLElement>(selector) ?? []),
        ];
        const inCategories = target.matches('[data-category]');
        const list = all(inCategories ? '[data-category]' : '[data-row]');
        const index = list.indexOf(
            inCategories
                ? target
                : (target
                      .closest('li')
                      ?.querySelector<HTMLElement>('[data-row]') ?? target),
        );
        const step = { ArrowDown: 1, ArrowUp: -1, PageDown: 8, PageUp: -8 }[
            event.key
        ];
        let next: HTMLElement | null | undefined;

        if (step !== undefined) {
            next =
                list[Math.max(0, Math.min(list.length - 1, index + step))] ??
                null;
        } else if (event.key === 'ArrowLeft' && !inCategories) {
            next = target.matches('[data-favourite]')
                ? list[index]
                : (all('[data-category][aria-pressed=true]')[0] ??
                  all('[data-category]')[0]);
        } else if (event.key === 'ArrowRight') {
            next = inCategories
                ? all('[data-row]')[0]
                : target
                      .closest('li')
                      ?.querySelector<HTMLElement>('[data-favourite]');
        } else {
            return;
        }

        event.preventDefault();
        event.stopPropagation();
        next?.focus();
    };

    const everything = !filters.q && !filters.category && !filters.list;

    return (
        // Arrow keys move between the buttons inside, as on a TV remote.
        <div
            ref={root}
            onKeyDown={moveFocus}
            className="flex min-h-0 flex-1 flex-col bg-linear-to-b from-[#0b2a5c] to-[#04122b] md:absolute md:inset-0"
        >
            <header className="flex items-center gap-3 px-4 py-3 md:w-[64%]">
                <Brand compact />
                <div className="relative ml-auto w-full max-w-xs">
                    <Search
                        aria-hidden
                        className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-sky-200/70"
                    />
                    <Input
                        type="search"
                        value={filters.q}
                        onChange={(event) =>
                            onFilter({ ...plainFilters, q: event.target.value })
                        }
                        placeholder="Search channels"
                        aria-label="Search channels"
                        className="border-white/20 bg-white/10 pl-8 text-white placeholder:text-sky-200/60"
                    />
                </div>
                <span className="hidden lg:block">
                    <WallClock />
                </span>
                <Button
                    variant="ghost"
                    size="icon"
                    onClick={onSettings}
                    aria-label="Settings"
                    className="shrink-0 hover:bg-white/10 hover:text-white"
                >
                    <Settings />
                </Button>
            </header>

            <div className="flex min-h-0 flex-1 flex-col gap-3 px-4 pb-4 md:w-[64%] md:flex-row">
                <nav
                    aria-label="Categories"
                    className="flex shrink-0 gap-1 overflow-x-auto md:w-52 md:flex-col md:overflow-x-hidden md:overflow-y-auto md:p-0.5"
                >
                    <CategoryButton
                        active={everything}
                        onClick={() => onFilter(plainFilters)}
                        total={guide?.total}
                        icon={<LayoutGrid />}
                    >
                        All channels
                    </CategoryButton>
                    <CategoryButton
                        active={filters.list === 'favourites'}
                        onClick={() =>
                            onFilter({ ...plainFilters, list: 'favourites' })
                        }
                        icon={<Heart />}
                    >
                        Favourites
                    </CategoryButton>
                    <CategoryButton
                        active={filters.list === 'recent'}
                        onClick={() =>
                            onFilter({ ...plainFilters, list: 'recent' })
                        }
                        icon={<Clock />}
                    >
                        Recently watched
                    </CategoryButton>
                    {guide?.categories.map(({ name, total }) => (
                        <CategoryButton
                            key={name}
                            active={filters.category === name}
                            onClick={() =>
                                onFilter({ ...plainFilters, category: name })
                            }
                            total={total}
                        >
                            {name === 'Undefined' ? 'Other' : name}
                        </CategoryButton>
                    ))}
                </nav>

                <section
                    aria-label="Channels"
                    className="flex min-h-0 min-w-0 flex-1 flex-col"
                >
                    <div className="mb-2 flex items-center gap-4 text-sm">
                        <select
                            aria-label="Country"
                            value={filters.country}
                            onChange={(event) =>
                                onFilter({ country: event.target.value })
                            }
                            className="h-9 min-w-0 flex-1 rounded-md border border-white/20 bg-[#0f3269] px-2 outline-none focus-visible:ring-2 focus-visible:ring-amber-300 md:max-w-60"
                        >
                            <option value="">All countries</option>
                            {guide?.countries
                                .map(({ code, total }) => ({
                                    code,
                                    total,
                                    label: countryName(code),
                                }))
                                .sort((a, b) => a.label.localeCompare(b.label))
                                .map(({ code, total, label }) => (
                                    <option key={code} value={code}>
                                        {label} ({total})
                                    </option>
                                ))}
                        </select>
                        <label className="flex shrink-0 items-center gap-2">
                            <input
                                type="checkbox"
                                checked={filters.working}
                                onChange={(event) =>
                                    onFilter({ working: event.target.checked })
                                }
                                className="size-4 accent-amber-300"
                            />
                            Hide off air
                        </label>
                    </div>

                    <ul
                        className="min-h-0 flex-1 overflow-y-auto overscroll-contain rounded-md"
                        aria-busy={loading}
                    >
                        {channels.map((channel) => (
                            <li
                                key={channel.id}
                                className="flex border-b border-white/5 [contain-intrinsic-size:auto_3.5rem] [content-visibility:auto]"
                            >
                                <button
                                    type="button"
                                    data-row
                                    aria-current={channel.id === current?.id}
                                    onClick={() => onPlay(channel)}
                                    className={cn(
                                        'group flex h-14 min-w-0 flex-1 items-center gap-3 px-3 text-left outline-none hover:bg-white/10 focus-visible:bg-amber-300 focus-visible:text-slate-950',
                                        channel.id === current?.id &&
                                            'bg-sky-500/35',
                                    )}
                                >
                                    <span className="w-12 shrink-0 text-sm tabular-nums opacity-70">
                                        {channel.number}
                                    </span>
                                    <ChannelLogo
                                        channel={channel}
                                        className="h-10 w-14 group-focus-visible:bg-slate-900/80"
                                    />
                                    <span className="min-w-0 flex-1">
                                        <span
                                            className={cn(
                                                'block truncate font-medium',
                                                channel.failed && 'opacity-60',
                                            )}
                                        >
                                            {channel.name}
                                        </span>
                                        <span className="block truncate text-xs opacity-70">
                                            {describeChannel(channel)}
                                            {channel.failed &&
                                                ' (off air last time)'}
                                        </span>
                                    </span>
                                </button>
                                <button
                                    type="button"
                                    data-favourite
                                    aria-pressed={channel.favourite}
                                    aria-label={`Favourite ${channel.name}`}
                                    onClick={() => onFavourite(channel)}
                                    className="flex w-12 shrink-0 items-center justify-center outline-none hover:bg-white/10 focus-visible:bg-amber-300 focus-visible:text-slate-950"
                                >
                                    <Heart
                                        className={cn(
                                            'size-4',
                                            channel.favourite
                                                ? 'fill-current'
                                                : 'opacity-50',
                                        )}
                                    />
                                </button>
                            </li>
                        ))}
                        {hasMore && !loading && (
                            <li className="flex justify-center p-4">
                                <div ref={sentinel}>
                                    <Spinner />
                                </div>
                            </li>
                        )}
                        {channels.length === 0 && (
                            <li className="p-8 text-center text-sm text-sky-100/80">
                                {loading
                                    ? 'Loading channels'
                                    : failed
                                      ? 'Could not load the guide. Check that NowStream is still running.'
                                      : filters.list === 'favourites'
                                        ? 'No favourites yet. Press the heart beside a channel to add it.'
                                        : filters.list === 'recent'
                                          ? 'Channels you watch will appear here.'
                                          : 'No channels match. Try another search or country.'}
                            </li>
                        )}
                    </ul>
                </section>
            </div>
        </div>
    );
}
