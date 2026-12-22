import { router } from '@inertiajs/react';
import { LayoutDashboard, RefreshCw, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { LayoutEditor } from '@/components/tv/layout-editor';
import { PlaylistForm } from '@/components/tv/playlist-form';
import { ThemeEditor } from '@/components/tv/theme-editor';
import type { ThemeDraft } from '@/components/tv/theme-editor';
import { ThemePicker } from '@/components/tv/theme-picker';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Spinner } from '@/components/ui/spinner';
import type { Theme } from '@/hooks/use-theme';
import type { Layout } from '@/lib/layout';
import type { SavedTheme } from '@/lib/theme';
import type { Network, Playlist } from '@/lib/tv-api';
import { cn } from '@/lib/utils';
import { destroy, refresh } from '@/routes/playlists';

export function SettingsDialog({
    open,
    onOpenChange,
    playlists,
    network,
    version,
    theme,
    themes,
    layout,
    onLayout,
    wide,
    categories,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    playlists: Playlist[];
    network: Network;
    version: string;
    theme: Theme;
    themes: SavedTheme[];
    layout: Layout;
    onLayout: (layout: Layout | null) => void;
    wide: boolean;
    categories: string[];
}) {
    const [arranging, setArranging] = useState(false);
    const [draft, setDraft] = useState<ThemeDraft | null>(null);
    const [busy, setBusy] = useState<number | null>(null);
    const [confirming, setConfirming] = useState<number | null>(null);
    const [error, setError] = useState<string | null>(null);

    const options = (id: number) => ({
        preserveScroll: true,
        preserveState: true,
        onStart: () => {
            setBusy(id);
            setError(null);
        },
        onError: (errors: Record<string, string>) =>
            setError(errors.playlist ?? 'That did not work. Try again.'),
        onFinish: () => {
            setBusy(null);
            setConfirming(null);
        },
    });

    return (
        <Dialog
            open={open}
            onOpenChange={(next) => {
                setDraft(null);
                setArranging(false);
                onOpenChange(next);
            }}
        >
            <DialogContent
                style={theme.surface.style}
                className={cn(
                    theme.surface.className,
                    'max-h-[90dvh] overflow-y-auto',
                    // Low and see-through behind, so the guide shows each change.
                    arranging &&
                        'see-through top-auto bottom-3 max-h-[48dvh] translate-y-0 sm:max-w-5xl',
                )}
            >
                {arranging ? (
                    <LayoutEditor
                        layout={layout}
                        onChange={onLayout}
                        wide={wide}
                        categories={categories}
                        onClose={() => setArranging(false)}
                    />
                ) : draft ? (
                    <ThemeEditor
                        draft={draft}
                        theme={theme}
                        onClose={() => setDraft(null)}
                    />
                ) : (
                    <>
                        <DialogHeader>
                            <DialogTitle>Settings</DialogTitle>
                            <DialogDescription>
                                Colours, layout, playlists and watching on other
                                devices.
                            </DialogDescription>
                        </DialogHeader>

                        <ThemePicker
                            theme={theme}
                            themes={themes}
                            onEdit={setDraft}
                        />

                        <section className="space-y-2">
                            <h3 className="text-sm font-semibold">
                                Layout on this device
                            </h3>
                            <Button
                                variant="secondary"
                                onClick={() => setArranging(true)}
                            >
                                <LayoutDashboard /> Change the layout
                            </Button>
                        </section>

                        <section className="space-y-2">
                            <h3 className="text-sm font-semibold">
                                Your playlists
                            </h3>
                            <ul className="divide-y rounded-md border">
                                {playlists.map((playlist) => (
                                    <li
                                        key={playlist.id}
                                        className="flex items-center gap-2 p-3 text-sm"
                                    >
                                        <div className="min-w-0 flex-1">
                                            <p className="truncate font-medium">
                                                {playlist.name}
                                            </p>
                                            <p className="truncate text-muted-foreground">
                                                {playlist.error ??
                                                    `${playlist.channels.toLocaleString()} channels from ${playlist.host}`}
                                            </p>
                                        </div>
                                        <Button
                                            variant="ghost"
                                            size="icon"
                                            disabled={busy !== null}
                                            aria-label={`Refresh ${playlist.name}`}
                                            onClick={() =>
                                                router.post(
                                                    refresh.url(playlist.id),
                                                    {},
                                                    options(playlist.id),
                                                )
                                            }
                                        >
                                            {busy === playlist.id ? (
                                                <Spinner />
                                            ) : (
                                                <RefreshCw />
                                            )}
                                        </Button>
                                        <Button
                                            variant={
                                                confirming === playlist.id
                                                    ? 'destructive'
                                                    : 'ghost'
                                            }
                                            size={
                                                confirming === playlist.id
                                                    ? 'default'
                                                    : 'icon'
                                            }
                                            disabled={busy !== null}
                                            aria-label={`Remove ${playlist.name}`}
                                            onClick={() =>
                                                confirming === playlist.id
                                                    ? router.delete(
                                                          destroy.url(
                                                              playlist.id,
                                                          ),
                                                          options(playlist.id),
                                                      )
                                                    : setConfirming(playlist.id)
                                            }
                                        >
                                            {confirming === playlist.id ? (
                                                'Remove?'
                                            ) : (
                                                <Trash2 />
                                            )}
                                        </Button>
                                    </li>
                                ))}
                            </ul>
                            {error && (
                                <p
                                    role="alert"
                                    className="text-sm text-destructive-foreground"
                                >
                                    {error}
                                </p>
                            )}
                        </section>

                        <section className="space-y-2">
                            <h3 className="text-sm font-semibold">
                                Add another playlist
                            </h3>
                            <PlaylistForm />
                        </section>

                        <section className="space-y-1 text-sm">
                            <h3 className="font-semibold">
                                Watch on other devices
                            </h3>
                            {network.shared ? (
                                <>
                                    <p className="text-muted-foreground">
                                        On the same Wi-Fi, open one of these in
                                        a browser or in the NowStream app:
                                    </p>
                                    <ul className="font-mono">
                                        {network.addresses.map((address) => (
                                            <li key={address}>{address}</li>
                                        ))}
                                    </ul>
                                </>
                            ) : (
                                <p className="text-muted-foreground">
                                    Only this device can connect right now. Turn
                                    on &ldquo;Share on home network&rdquo; from
                                    the NowStream icon in the system tray, or
                                    start the server with <code>--share</code>.
                                </p>
                            )}
                        </section>
                        <p className="text-xs text-muted-foreground">
                            NowStream {version}
                        </p>
                    </>
                )}
            </DialogContent>
        </Dialog>
    );
}
