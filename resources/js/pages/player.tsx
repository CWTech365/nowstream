import { Head } from '@inertiajs/react';
import {
    ChevronDown,
    ChevronUp,
    Heart,
    LayoutList,
    Maximize,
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
import { PlaylistForm } from '@/components/tv/playlist-form';
import { SettingsDialog } from '@/components/tv/settings-dialog';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { useChannelPlayer } from '@/hooks/use-channel-player';
import { useLineup } from '@/hooks/use-lineup';
import {
    describeChannel,
    fetchChannelByNumber,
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
    suggestedPlaylist: string;
    network: Network;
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
    if (props.playlists.length === 0) {
        return <Setup suggestedPlaylist={props.suggestedPlaylist} />;
    }

    return <Television {...props} />;
}

function Setup({ suggestedPlaylist }: { suggestedPlaylist: string }) {
    return (
        <main className="dark flex min-h-dvh items-center justify-center bg-linear-to-b from-[#0b2a5c] to-[#04122b] p-6 text-white">
            <Head title="Set up" />
            <div className="w-full max-w-md space-y-6">
                <Brand />
                <div className="space-y-2">
                    <h1 className="text-3xl font-semibold tracking-tight">
                        Connect your channels
                    </h1>
                    <p className="text-sky-100/80">
                        Paste a playlist link and NowStream will find every
                        channel in it. The link below is iptv-org&rsquo;s list
                        of publicly available channels.
                    </p>
                </div>
                <PlaylistForm initialUrl={suggestedPlaylist} />
            </div>
        </main>
    );
}

function Television({ playlists, lastChannel, network, version }: Props) {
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

    const playlistVersion = playlists
        .map((playlist) => `${playlist.id}@${playlist.importedAt}`)
        .join();
    const lineup = useLineup(filters, playlistVersion);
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
            settingsOpen ||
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
            onPointerMove={() => !showGuide && wake()}
            className={cn(
                'dark fixed inset-0 flex flex-col overflow-hidden bg-black text-white',
                !showGuide && !showBar && 'cursor-none',
            )}
        >
            <Head title={current?.name ?? 'Guide'} />

            {/* One video element throughout: opening the guide only moves it. */}
            <div
                className={cn(
                    'relative shrink-0 overflow-hidden bg-black',
                    showGuide
                        ? 'aspect-video w-full md:absolute md:top-4 md:right-4 md:z-10 md:w-[34%] md:rounded-lg'
                        : 'absolute inset-0',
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
                    filters={filters}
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
                />
            )}

            {guideOpen && isWide && current && (
                <aside className="absolute right-4 bottom-4 z-10 w-[34%] space-y-2 text-sm">
                    <p className="text-lg font-semibold">{current.name}</p>
                    <p className="text-sky-100/80">
                        Channel {current.number}, {describeChannel(current)}
                    </p>
                    <p className="text-xs text-sky-100/60">
                        Arrows to browse, Enter to watch, Esc for full picture,
                        numbers to tune
                    </p>
                </aside>
            )}

            {current && !showGuide && (
                <div
                    className={cn(
                        'absolute inset-x-0 bottom-0 bg-linear-to-t from-[#04122b] via-[#04122b]/90 to-transparent px-6 pt-16 pb-6 transition-opacity motion-reduce:transition-none',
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
                            <p className="text-sm text-sky-100/80 tabular-nums">
                                {current.number}
                            </p>
                            <p className="truncate text-2xl font-semibold">
                                {current.name}
                            </p>
                            <p className="truncate text-sm text-sky-100/80">
                                {describeChannel(current)}
                            </p>
                        </div>
                        <div className="flex gap-1 [&_button]:hover:bg-white/15 [&_button]:hover:text-white">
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
                                        current.favourite && 'fill-current',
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
                    className="absolute top-6 left-6 z-20 rounded-md bg-[#0b2a5c] px-4 py-2 text-2xl font-semibold tabular-nums"
                >
                    {digits || notice}
                </p>
            )}

            <SettingsDialog
                open={settingsOpen}
                onOpenChange={setSettingsOpen}
                playlists={playlists}
                network={network}
                version={version}
            />
        </div>
    );
}
