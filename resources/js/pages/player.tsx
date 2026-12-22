import { Head } from '@inertiajs/react';
import {
    ChevronDown,
    ChevronUp,
    Heart,
    LayoutList,
    Maximize,
    Power,
    Undo2,
    Volume2,
    VolumeX,
} from 'lucide-react';
import {
    useEffect,
    useEffectEvent,
    useRef,
    useState,
    useSyncExternalStore,
} from 'react';
import { Brand } from '@/components/tv/brand';
import { ChannelLogo } from '@/components/tv/channel-logo';
import { Guide } from '@/components/tv/guide';
import { NowPlaying } from '@/components/tv/now-playing';
import { PlaylistForm } from '@/components/tv/playlist-form';
import { PowerDialog, TurnedOff } from '@/components/tv/power';
import { SettingsDialog } from '@/components/tv/settings-dialog';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { useChannelPlayer } from '@/hooks/use-channel-player';
import { useLayout } from '@/hooks/use-layout';
import { useLineup } from '@/hooks/use-lineup';
import { useTheme } from '@/hooks/use-theme';
import { fitLayout } from '@/lib/layout';
import type { SavedTheme } from '@/lib/theme';
import {
    describeChannel,
    fetchChannelByNumber,
    fetchChannels,
    fetchGuide,
    saveFavourite,
} from '@/lib/tv-api';
import type {
    Channel,
    Filters,
    Guide as GuideData,
    Network,
    Playlist,
} from '@/lib/tv-api';
import { cn } from '@/lib/utils';

type Props = {
    playlists: Playlist[];
    lastChannel: Channel | null;
    themes: SavedTheme[];
    suggestedPlaylist: string;
    network: Network;
    /** On the computer NowStream runs on, where it can be turned off. */
    canControl: boolean;
    version: string;
};

const noFilters: Filters = {
    q: '',
    category: '',
    country: '',
    list: '',
    working: false,
};

const wideScreen = '(min-width: 768px)';

function subscribeToWidth(callback: () => void) {
    const query = window.matchMedia(wideScreen);
    query.addEventListener('change', callback);

    return () => query.removeEventListener('change', callback);
}

export default function Player(props: Props) {
    const { surface } = useTheme(props.themes);
    const [off, setOff] = useState(false);
    const [asking, setAsking] = useState(false);

    if (off) {
        return (
            <>
                <Head title="Off" />
                <TurnedOff surface={surface} />
            </>
        );
    }

    const onPower = props.canControl ? () => setAsking(true) : undefined;
    const power = (
        <PowerDialog
            open={asking}
            onOpenChange={setAsking}
            onOff={() => setOff(true)}
            surface={surface}
        />
    );

    if (props.playlists.length === 0) {
        return (
            <>
                <Setup
                    suggestedPlaylist={props.suggestedPlaylist}
                    themes={props.themes}
                    onPower={onPower}
                />
                {power}
            </>
        );
    }

    return (
        <>
            <Television {...props} onPower={onPower} powerOpen={asking} />
            {power}
        </>
    );
}

function Setup({
    suggestedPlaylist,
    themes,
    onPower,
}: Pick<Props, 'suggestedPlaylist' | 'themes'> & { onPower?: () => void }) {
    const { surface } = useTheme(themes);

    return (
        <main
            style={surface.style}
            className={cn(
                surface.className,
                'flex min-h-dvh items-center justify-center bg-linear-to-b from-guide-from to-guide-to p-6',
            )}
        >
            <Head title="Set up" />
            <div className="w-full max-w-md space-y-6">
                <Brand />
                <div className="space-y-2">
                    <h1 className="text-3xl font-semibold tracking-tight">
                        Connect your channels
                    </h1>
                    <p className="text-muted-foreground">
                        Paste a playlist link and NowStream will find every
                        channel in it. The link below is iptv-org&rsquo;s list
                        of publicly available channels.
                    </p>
                </div>
                <PlaylistForm initialUrl={suggestedPlaylist} />
                {onPower && (
                    <Button variant="ghost" onClick={onPower} className="-ml-3">
                        <Power /> Turn off NowStream
                    </Button>
                )}
            </div>
        </main>
    );
}

function Television({
    playlists,
    lastChannel,
    themes,
    network,
    canControl,
    version,
    onPower,
    powerOpen,
}: Props & { onPower?: () => void; powerOpen: boolean }) {
    const theme = useTheme(themes);
    const [savedLayout, saveLayout] = useLayout();
    const [recent, setRecent] = useState<Channel[]>([]);
    const videoRef = useRef<HTMLVideoElement>(null);
    const rootRef = useRef<HTMLDivElement>(null);
    const [current, setCurrent] = useState<Channel | null>(lastChannel);
    const [previous, setPrevious] = useState<Channel | null>(null);
    const [filters, setFilters] = useState(noFilters);
    const [guide, setGuide] = useState<GuideData | null>(null);
    const [guideOpen, setGuideOpen] = useState(lastChannel === null);
    const [settingsOpen, setSettingsOpen] = useState(false);
    const [barVisible, setBarVisible] = useState(true);
    const [activity, setActivity] = useState(0);
    const [muted, setMuted] = useState(false);
    const [digits, setDigits] = useState('');
    const [notice, setNotice] = useState('');
    const isWide = useSyncExternalStore(
        subscribeToWidth,
        () => window.matchMedia(wideScreen).matches,
        () => true,
    );

    const layout = fitLayout(savedLayout, isWide);

    const playlistVersion = playlists
        .map((playlist) => `${playlist.id}@${playlist.importedAt}`)
        .join();
    // A category taken off the screen must not go on narrowing the list.
    const noCategories = layout.categories === 'hidden';
    const shownFilters: Filters = {
        ...filters,
        list: noCategories ? '' : filters.list,
        category:
            noCategories || layout.without.includes(filters.category)
                ? ''
                : filters.category,
    };
    const lineup = useLineup(shownFilters, playlistVersion);
    const { status, retry } = useChannelPlayer(videoRef, current, () =>
        setMuted(true),
    );
    const showGuide = guideOpen || !isWide;
    const showBar = !showGuide && (barVisible || status !== 'playing');

    useEffect(() => {
        fetchGuide()
            .then(setGuide)
            .catch(() => undefined);
    }, [playlistVersion]);

    useEffect(() => {
        if (!guideOpen) {
            return;
        }

        fetchChannels({ ...noFilters, list: 'recent' }, 1)
            .then(({ channels }) => setRecent(channels.slice(0, 9)))
            .catch(() => undefined);
    }, [guideOpen, playlistVersion]);

    // The banner fades once the picture is up and nothing has been pressed.
    useEffect(() => {
        if (status !== 'playing') {
            return;
        }

        const timer = setTimeout(() => setBarVisible(false), 4000);

        return () => clearTimeout(timer);
    }, [activity, status, current?.id]);

    useEffect(() => {
        if (current && 'mediaSession' in navigator) {
            navigator.mediaSession.metadata = new MediaMetadata({
                title: current.name,
                artist: 'NowStream',
                artwork: current.logo ? [{ src: current.logo }] : [],
            });
        }
    }, [current]);

    const wake = () => {
        setBarVisible(true);
        setActivity((count) => count + 1);
    };

    const watch = (channel: Channel) => {
        if (channel.id === current?.id) {
            setGuideOpen(false);

            if (status === 'failed') {
                retry();
            }

            return;
        }

        setPrevious(current);
        setCurrent(channel);
        setGuideOpen(false);
        wake();
    };

    const zap = async (step: 1 | -1) => {
        const { channels } = lineup;
        const index = channels.findIndex(({ id }) => id === current?.id);

        if (index === -1) {
            if (channels[0]) {
                watch(channels[0]);
            }

            return;
        }

        let next: Channel | undefined = channels[index + step];

        if (!next && step === 1) {
            next = (await lineup.loadMore())[0] ?? channels[0];
        }

        if (next) {
            watch(next);
        }
    };

    const toggleFavourite = (channel: Channel) => {
        const favourite = !channel.favourite;
        lineup.update(channel.id, { favourite });

        if (channel.id === current?.id) {
            setCurrent({ ...current, favourite });
        }

        void saveFavourite(channel.id, favourite);
    };

    const toggleFullscreen = () => {
        const video = videoRef.current as
            (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null;

        if (document.fullscreenElement) {
            void document.exitFullscreen();
        } else if (rootRef.current?.requestFullscreen) {
            setGuideOpen(false);
            void rootRef.current.requestFullscreen().catch(() => undefined);
        } else {
            // iPhones only allow the video itself to fill the screen.
            video?.webkitEnterFullscreen?.();
        }
    };

    // Typing a number tunes to it after a short pause, like a remote.
    const tuneTo = useEffectEvent((entered: string) => {
        setDigits('');
        fetchChannelByNumber(Number(entered))
            .then(watch)
            .catch(() => setNotice(`There is no channel ${Number(entered)}`));
    });

    useEffect(() => {
        if (!digits) {
            return;
        }

        const timer = setTimeout(() => tuneTo(digits), 1500);

        return () => clearTimeout(timer);
    }, [digits]);

    useEffect(() => {
        if (!notice) {
            return;
        }

        const timer = setTimeout(() => setNotice(''), 3000);

        return () => clearTimeout(timer);
    }, [notice]);

    const handleKey = useEffectEvent((event: KeyboardEvent) => {
        const target = event.target as HTMLElement;
        const typing = target.matches?.('input, select, textarea');

        if (
            // Escape has just closed the settings.
            event.defaultPrevented ||
            settingsOpen ||
            powerOpen ||
            event.ctrlKey ||
            event.metaKey ||
            event.altKey ||
            (typing && event.key !== 'Escape')
        ) {
            return;
        }

        const onButton = target.matches?.('button, a');

        if (/^\d$/.test(event.key)) {
            setDigits((entered) => (entered + event.key).slice(-6));
        } else if (event.key === 'Escape' || event.key === 'g') {
            setGuideOpen(!guideOpen);
        } else if (event.key === 'f') {
            toggleFullscreen();
        } else if (event.key === 'm') {
            setMuted(!muted);
        } else if (event.key === 'h' && current) {
            toggleFavourite(current);
            wake();
        } else if (event.key === 'ChannelUp' || event.key === 'ChannelDown') {
            void zap(event.key === 'ChannelUp' ? 1 : -1);
        } else if (showGuide) {
            return;
        } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
            void zap(event.key === 'ArrowUp' ? 1 : -1);
        } else if (event.key === 'ArrowLeft' && previous) {
            watch(previous);
        } else if (event.key === 'Enter' && !onButton) {
            setGuideOpen(true);
        } else {
            wake();

            return;
        }

        event.preventDefault();
    });

    useEffect(() => {
        const listener = (event: KeyboardEvent) => handleKey(event);
        window.addEventListener('keydown', listener);

        return () => window.removeEventListener('keydown', listener);
    }, []);

    return (
        <div
            ref={rootRef}
            style={theme.surface.style}
            onPointerMove={() => !showGuide && wake()}
            className={cn(
                theme.surface.className,
                'fixed inset-0 flex flex-col overflow-hidden bg-black',
                !showGuide && !showBar && 'cursor-none',
            )}
        >
            <Head title={current?.name ?? 'Guide'} />

            {/* One video element throughout: opening the guide only moves it. */}
            <div
                className={cn(
                    'relative shrink-0 overflow-hidden bg-black text-white',
                    !showGuide || (isWide && layout.preview === 'hidden')
                        ? 'absolute inset-0'
                        : isWide
                          ? 'absolute top-4 z-10 aspect-video rounded-lg'
                          : 'aspect-video w-full',
                    showGuide &&
                        isWide &&
                        {
                            right: 'right-4 w-[34%]',
                            left: 'left-4 w-[34%]',
                            top: 'left-4 h-[38dvh]',
                            hidden: '',
                        }[layout.preview],
                )}
            >
                <video
                    ref={videoRef}
                    muted={muted}
                    playsInline
                    onClick={() => {
                        if (isWide) {
                            setGuideOpen(!guideOpen);
                        }
                    }}
                    className="size-full object-contain"
                />
                {status === 'loading' && (
                    <div
                        role="status"
                        className="pointer-events-none absolute inset-0 flex items-center justify-center gap-3"
                    >
                        <Spinner className="size-6" />
                        <span className="sr-only">Tuning in</span>
                    </div>
                )}
                {status === 'failed' && (
                    <div
                        role="alert"
                        className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black p-4 text-center"
                    >
                        <p className="font-medium">
                            {current?.name} isn&rsquo;t available right now
                        </p>
                        <p
                            className={cn(
                                'max-w-md text-sm text-white/70',
                                showGuide && 'hidden lg:block',
                            )}
                        >
                            {current?.geoBlocked
                                ? 'The playlist marks it as geo-blocked, so it may not be offered in your country.'
                                : 'It may be off air, or not offered in your country.'}
                        </p>
                        <div className="flex gap-2">
                            <Button size="sm" onClick={() => void zap(1)}>
                                Next channel
                            </Button>
                            <Button
                                size="sm"
                                variant="secondary"
                                onClick={retry}
                            >
                                Try again
                            </Button>
                        </div>
                    </div>
                )}
                {status === 'idle' && (
                    <p className="absolute inset-0 flex items-center justify-center text-sm text-white/70">
                        Choose a channel to start watching
                    </p>
                )}
                {muted && status === 'playing' && (
                    <Button
                        size="sm"
                        onClick={() => setMuted(false)}
                        className="absolute top-3 left-3"
                    >
                        <VolumeX /> Turn sound on
                    </Button>
                )}
                {!isWide && status === 'playing' && (
                    <Button
                        size="icon"
                        variant="secondary"
                        aria-label="Full screen"
                        onClick={toggleFullscreen}
                        className="absolute right-3 bottom-3"
                    >
                        <Maximize />
                    </Button>
                )}
            </div>

            {showGuide && (
                <Guide
                    guide={guide}
                    filters={shownFilters}
                    onFilter={(change) =>
                        setFilters((active) => ({ ...active, ...change }))
                    }
                    channels={lineup.channels}
                    loading={lineup.loading}
                    failed={lineup.failed}
                    hasMore={lineup.hasMore}
                    onMore={() => void lineup.loadMore()}
                    current={current}
                    onPlay={watch}
                    onFavourite={toggleFavourite}
                    onSettings={() => setSettingsOpen(true)}
                    onPower={onPower}
                    layout={layout}
                    wide={isWide}
                >
                    {isWide && current && layout.preview !== 'hidden' && (
                        <NowPlaying
                            channel={current}
                            recent={recent
                                .filter(({ id }) => id !== current.id)
                                .slice(0, 8)}
                            preview={layout.preview}
                            onPlay={watch}
                        />
                    )}
                </Guide>
            )}

            {current && !showGuide && (
                <div
                    className={cn(
                        'absolute inset-x-0 bottom-0 bg-linear-to-t from-player-scrim from-75% to-transparent px-6 pt-16 pb-6 transition-opacity motion-reduce:transition-none',
                        showBar
                            ? 'opacity-100'
                            : 'pointer-events-none opacity-0',
                    )}
                >
                    <div className="flex items-center gap-4">
                        <ChannelLogo
                            key={current.id}
                            channel={current}
                            className="h-16 w-24"
                        />
                        <div className="min-w-0 flex-1">
                            <p className="text-sm text-muted-foreground tabular-nums">
                                {current.number}
                            </p>
                            <p className="truncate text-2xl font-semibold">
                                {current.name}
                            </p>
                            <p className="truncate text-sm text-muted-foreground">
                                {describeChannel(current)}
                            </p>
                        </div>
                        <div className="flex gap-1">
                            {previous && (
                                <Button
                                    variant="ghost"
                                    size="icon"
                                    aria-label={`Back to ${previous.name}`}
                                    onClick={() => watch(previous)}
                                >
                                    <Undo2 />
                                </Button>
                            )}
                            <Button
                                variant="ghost"
                                size="icon"
                                aria-label="Channel down"
                                onClick={() => void zap(-1)}
                            >
                                <ChevronDown />
                            </Button>
                            <Button
                                variant="ghost"
                                size="icon"
                                aria-label="Channel up"
                                onClick={() => void zap(1)}
                            >
                                <ChevronUp />
                            </Button>
                            <Button
                                variant="ghost"
                                size="icon"
                                aria-label="Favourite"
                                aria-pressed={current.favourite}
                                onClick={() => toggleFavourite(current)}
                            >
                                <Heart
                                    className={cn(
                                        current.favourite &&
                                            'fill-current text-favourite',
                                    )}
                                />
                            </Button>
                            <Button
                                variant="ghost"
                                size="icon"
                                aria-label={muted ? 'Turn sound on' : 'Mute'}
                                onClick={() => setMuted(!muted)}
                            >
                                {muted ? <VolumeX /> : <Volume2 />}
                            </Button>
                            <Button
                                variant="ghost"
                                size="icon"
                                aria-label="Full screen"
                                onClick={toggleFullscreen}
                            >
                                <Maximize />
                            </Button>
                            <Button
                                variant="ghost"
                                onClick={() => setGuideOpen(true)}
                            >
                                <LayoutList /> Guide
                            </Button>
                        </div>
                    </div>
                </div>
            )}

            {(digits || notice) && (
                <p
                    role="status"
                    className="absolute top-6 left-6 z-20 rounded-md bg-popover px-4 py-2 text-2xl font-semibold tabular-nums"
                >
                    {digits || notice}
                </p>
            )}

            <SettingsDialog
                open={settingsOpen}
                onOpenChange={setSettingsOpen}
                playlists={playlists}
                network={network}
                canControl={canControl}
                version={version}
                theme={theme}
                themes={themes}
                layout={savedLayout}
                onLayout={saveLayout}
                wide={isWide}
                categories={guide?.categories.map(({ name }) => name) ?? []}
            />
        </div>
    );
}
