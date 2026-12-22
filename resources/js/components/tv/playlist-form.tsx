import { useForm } from '@inertiajs/react';
import InputError from '@/components/input-error';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { store } from '@/routes/playlists';

export function PlaylistForm({
    initialUrl = '',
    onAdded,
}: {
    initialUrl?: string;
    onAdded?: () => void;
}) {
    const form = useForm({ url: initialUrl, name: '' });

    return (
        <form
            className="space-y-3"
            onSubmit={(event) => {
                event.preventDefault();
                form.post(store.url(), {
                    preserveScroll: true,
                    onSuccess: () => {
                        form.reset();
                        onAdded?.();
                    },
                });
            }}
        >
            <div className="space-y-1.5">
                <Label htmlFor="playlist-url">Playlist link (M3U)</Label>
                <Input
                    id="playlist-url"
                    type="url"
                    inputMode="url"
                    required
                    value={form.data.url}
                    onChange={(event) =>
                        form.setData('url', event.target.value)
                    }
                    placeholder="https://"
                    aria-invalid={form.errors.url ? true : undefined}
                />
                <InputError message={form.errors.url} />
            </div>
            <div className="space-y-1.5">
                <Label htmlFor="playlist-name">Name (optional)</Label>
                <Input
                    id="playlist-name"
                    maxLength={80}
                    value={form.data.name}
                    onChange={(event) =>
                        form.setData('name', event.target.value)
                    }
                />
            </div>
            <Button type="submit" disabled={form.processing}>
                {form.processing && <Spinner />}
                {form.processing ? 'Finding channels' : 'Connect playlist'}
            </Button>
        </form>
    );
}
