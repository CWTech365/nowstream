import {
    Clock,
    Heart,
    LayoutGrid,
    Power,
    Search,
    Settings,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';
import { Brand } from '@/components/tv/brand';
import { ChannelItem } from '@/components/tv/channel-item';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { inOrder } from '@/lib/layout';
import type { Layout } from '@/lib/layout';
import { countryName } from '@/lib/tv-api';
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
    /** Only on the computer NowStream runs on. */
    onPower?: () => void;
    layout: Layout;
    wide: boolean;
    /** What sits beside the small picture. */
    children?: ReactNode;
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
                'flex shrink-0 items-center gap-2 rounded-md px-3 py-2 text-left text-sm whitespace-nowrap outline-none focus-visible:bg-channel-focus focus-visible:text-channel-focus-foreground [&_svg]:size-4',
                active
                    ? 'bg-accent font-semibold text-accent-foreground shadow-[inset_4px_0_var(--brand)]'
                    : 'hover:bg-accent/60',
            )}
        >
            {icon}
            {children}
            {total !== undefined && (
                <span className="ml-auto hidden text-xs font-normal tabular-nums opacity-80 md:inline">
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
    onPower,
    layout,
    wide,
    children,
}: Props) {
    const root = useRef<HTMLDivElement>(null);
    const sentinel = useRef<HTMLDivElement>(null);
    const loadMore = useRef(onMore);
    const lastRow = useRef<HTMLElement | null>(null);
    const landed = useRef(false);
    const { channels: style, categories, preview, show } = layout;
    const beside = wide && (preview === 'left' || preview === 'right');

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

    // Opening the guide lands on what you are watching, or else the first
    // channel, ready for the arrows.
    useEffect(() => {
        if (landed.current || channels.length === 0) {
            return;
        }

        landed.current = true;
        const playing = root.current?.querySelector<HTMLElement>(
            '[data-row][aria-current=true]',
        );

        if (playing) {
            playing.focus({ preventScroll: true });
            playing.scrollIntoView({ block: 'center' });
        } else if (wide && document.activeElement === document.body) {
            root.current
                ?.querySelector<HTMLElement>('[data-row]')
                ?.focus({ preventScroll: true });
        }
    }, [channels.length, wide]);

    const moveFocus = (event: KeyboardEvent<HTMLDivElement>) => {
        const target = event.target as HTMLElement;
        const { key } = event;
        const all = (selector: string) => [
            ...(root.current?.querySelectorAll<HTMLElement>(selector) ?? []),
        ];
        const first = (...selectors: string[]) =>
            selectors.map((selector) => all(selector)[0]).find(Boolean);
        const stay = target;

        const rows = () =>
            lastRow.current?.isConnected
                ? lastRow.current
                : first('[data-row]');
        const category = () =>
            first('[data-category][aria-pressed=true]', '[data-category]');
        const search = () => first('[data-search]');
        const hideOffAir = () => first('[data-off-air]');
        const recent = () => first('[data-recent]');

        const step = (
            list: HTMLElement[],
            from: HTMLElement,
            by: number,
        ): HTMLElement =>
            list[
                Math.max(0, Math.min(list.length - 1, list.indexOf(from) + by))
            ] ?? stay;
        const jump = { ArrowDown: 1, ArrowUp: -1, PageDown: 8, PageUp: -8 }[
            key
        ];
        let next: HTMLElement | undefined;

        if (target.matches('[data-search]')) {
            const box = target as HTMLInputElement;

            if (key === 'ArrowDown') {
                next =
                    (categories === 'top' ? category() : undefined) ??
                    hideOffAir();
            } else if (
                key === 'ArrowRight' &&
                box.selectionStart === box.value.length
            ) {
                next = first('[data-settings]');
            }
        } else if (target.matches('[data-settings]')) {
            next = {
                ArrowLeft: search(),
                ArrowDown: rows(),
                ArrowUp: stay,
                ArrowRight: first('[data-power]') ?? stay,
            }[key];
        } else if (target.matches('[data-power]')) {
            next = {
                ArrowLeft: first('[data-settings]'),
                ArrowDown: rows(),
                ArrowUp: stay,
                ArrowRight: stay,
            }[key];
        } else if (target.matches('select')) {
            // Up and down change the country, so only right leads away.
            next = key === 'ArrowRight' ? hideOffAir() : undefined;
        } else if (target.matches('[data-off-air]')) {
            next = {
                ArrowLeft: first('select'),
                ArrowRight: stay,
                ArrowDown: rows() ?? stay,
                ArrowUp:
                    (categories === 'top' ? category() : undefined) ?? search(),
            }[key];
        } else if (target.matches('[data-category]')) {
            const list = all('[data-category]');

            if (categories === 'top') {
                next = {
                    ArrowLeft: step(list, target, -1),
                    ArrowRight: step(list, target, 1),
                    ArrowUp: search(),
                    ArrowDown: hideOffAir(),
                }[key];
            } else if (jump) {
                next =
                    jump < 0 && target === list[0]
                        ? search()
                        : step(list, target, jump);
            } else if (key === 'ArrowRight') {
                next = rows() ?? hideOffAir();
            } else if (key === 'ArrowLeft') {
                next = (preview === 'left' ? recent() : undefined) ?? stay;
            }
        } else if (target.matches('[data-recent]')) {
            if (jump) {
                next = step(all('[data-recent]'), target, jump);
            } else if (key === 'ArrowLeft') {
                next = preview === 'left' ? stay : rows();
            } else if (key === 'ArrowRight') {
                next =
                    preview === 'left'
                        ? ((categories === 'side' ? category() : undefined) ??
                          rows())
                        : stay;
            }
        } else {
            const row = target
                .closest('li')
                ?.querySelector<HTMLElement>('[data-row]');

            if (!row) {
                return;
            }

            const list = all('[data-row]');
            const onHeart = target.matches('[data-favourite]');
            const index = list.indexOf(row);
            // Tiles on the same line as the first one make up the columns.
            const columns =
                style === 'grid'
                    ? list.filter(
                          (other) =>
                              other.getBoundingClientRect().top ===
                              list[0].getBoundingClientRect().top,
                      ).length
                    : 1;
            const before =
                (categories === 'side' ? category() : undefined) ??
                (preview === 'left' ? recent() : undefined) ??
                stay;
            const after = (preview === 'right' ? recent() : undefined) ?? stay;

            if (jump) {
                next =
                    jump < 0 && index < columns
                        ? hideOffAir()
                        : step(list, row, jump * columns);
            } else if (key === 'ArrowLeft') {
                next = onHeart
                    ? row
                    : index % columns === 0
                      ? before
                      : list[index - 1];
            } else if (key === 'ArrowRight') {
                next =
                    style === 'grid'
                        ? (index + 1) % columns === 0
                            ? after
                            : (list[index + 1] ?? after)
                        : onHeart
                          ? after
                          : (row.parentElement?.querySelector<HTMLElement>(
                                '[data-favourite]',
                            ) ?? stay);
            }
        }

        if (!next) {
            return;
        }

        event.preventDefault();
        event.stopPropagation();
        next.focus();
    };

    const everything = !filters.q && !filters.category && !filters.list;

    return (
        // Arrow keys move between the buttons inside, as on a TV remote.
        <div
            ref={root}
            onKeyDown={moveFocus}
            onFocus={({ target }) => {
                if (target.matches('[data-row]')) {
                    lastRow.current = target;
                }
            }}
            className={cn(
                'flex min-h-0 flex-1 flex-col bg-linear-to-b from-guide-from to-guide-to',
                wide && 'absolute inset-0',
                wide && preview === 'top' && 'pt-[calc(38dvh+1rem)]',
            )}
        >
            <header
                className={cn(
                    'flex items-center gap-3 px-4 py-3',
                    beside && 'w-[64%]',
                    beside && preview === 'left' && 'ml-auto',
                )}
            >
                <Brand compact />
                <div className="relative ml-auto w-full max-w-xs">
                    <Search
                        aria-hidden
                        className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
                    />
                    <Input
                        type="search"
                        data-search
                        value={filters.q}
                        onChange={(event) =>
                            onFilter({ ...plainFilters, q: event.target.value })
                        }
                        placeholder="Search channels"
                        aria-label="Search channels"
                        className="border-input bg-card pl-8"
                    />
                </div>
                {show.clock && (
                    <span className="hidden lg:block">
                        <WallClock />
                    </span>
                )}
                <Button
                    variant="ghost"
                    size="icon"
                    data-settings
                    onClick={onSettings}
                    aria-label="Settings"
                    className="shrink-0"
                >
                    <Settings />
                </Button>
                {onPower && (
                    <Button
                        variant="ghost"
                        size="icon"
                        data-power
                        onClick={onPower}
                        aria-label="Turn off NowStream"
                        className="-ml-2 shrink-0"
                    >
                        <Power />
                    </Button>
                )}
            </header>

            <div
                className={cn(
                    'flex min-h-0 flex-1 flex-col gap-3 px-4 pb-4',
                    beside && 'w-[64%]',
                    beside && preview === 'left' && 'ml-auto',
                    categories === 'side' && 'flex-row',
                )}
            >
                {categories !== 'hidden' && (
                    <nav
                        aria-label="Categories"
                        className={cn(
                            'flex shrink-0 gap-1',
                            categories === 'side'
                                ? 'w-52 flex-col overflow-x-hidden overflow-y-auto p-0.5'
                                : '[scrollbar-width:none]! overflow-x-auto md:[scrollbar-width:thin]! md:pb-1',
                        )}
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
                                onFilter({
                                    ...plainFilters,
                                    list: 'favourites',
                                })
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
                        {inOrder(guide?.categories ?? [], layout.order)
                            .filter(
                                ({ name }) => !layout.without.includes(name),
                            )
                            .map(({ name, total }) => (
                                <CategoryButton
                                    key={name}
                                    active={filters.category === name}
                                    onClick={() =>
                                        onFilter({
                                            ...plainFilters,
                                            category: name,
                                        })
                                    }
                                    total={total}
                                >
                                    {name === 'Undefined' ? 'Other' : name}
                                </CategoryButton>
                            ))}
                    </nav>
                )}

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
                            className="h-9 min-w-0 flex-1 rounded-md border border-input bg-card px-2 outline-none focus-visible:ring-2 focus-visible:ring-ring md:max-w-60"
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
                                data-off-air
                                checked={filters.working}
                                onChange={(event) =>
                                    onFilter({ working: event.target.checked })
                                }
                                className="size-4 rounded-sm accent-primary outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                            />
                            Hide off air
                        </label>
                    </div>

                    <ul
                        className={cn(
                            'min-h-0 flex-1 overflow-y-auto overscroll-contain rounded-md',
                            style === 'grid' &&
                                'grid grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] content-start gap-2',
                        )}
                        aria-busy={loading}
                    >
                        {channels.map((channel) => (
                            <ChannelItem
                                key={channel.id}
                                channel={channel}
                                playing={channel.id === current?.id}
                                style={style}
                                show={show}
                                onPlay={onPlay}
                                onFavourite={onFavourite}
                            />
                        ))}
                        {hasMore && !loading && (
                            <li className="col-span-full flex justify-center p-4">
                                <div ref={sentinel}>
                                    <Spinner />
                                </div>
                            </li>
                        )}
                        {channels.length === 0 && (
                            <li className="col-span-full p-8 text-center text-sm text-muted-foreground">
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
            {children}
        </div>
    );
}
