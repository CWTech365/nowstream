import { Check, Paintbrush, Pencil } from 'lucide-react';
import type { CSSProperties } from 'react';
import type { ThemeDraft } from '@/components/tv/theme-editor';
import { Button } from '@/components/ui/button';
import type { Theme } from '@/hooks/use-theme';
import { presets, themeVariables } from '@/lib/theme';
import type { SavedTheme, ThemeColours } from '@/lib/theme';

function Swatch({ colours }: { colours: ThemeColours }) {
    return (
        <span
            aria-hidden
            style={themeVariables(colours) as CSSProperties}
            className="block space-y-1 rounded-t-md bg-linear-to-b from-guide-from to-guide-to p-2.5"
        >
            <span className="block h-1.5 w-3/5 rounded-full bg-foreground" />
            <span className="block h-3 rounded-sm bg-channel-focus" />
            <span className="block h-1.5 w-2/5 rounded-full bg-channel-playing" />
        </span>
    );
}

export function ThemePicker({
    theme,
    themes,
    onEdit,
}: {
    theme: Theme;
    themes: SavedTheme[];
    onEdit: (draft: ThemeDraft) => void;
}) {
    return (
        <section className="space-y-2">
            <h3 className="text-sm font-semibold">Theme on this device</h3>
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {[...presets, ...themes].map((option) => {
                    const chosen = option.id === theme.id;
                    const { id } = option;

                    return (
                        <li
                            key={id}
                            className="relative rounded-lg border has-aria-pressed:border-ring"
                        >
                            <button
                                type="button"
                                aria-pressed={chosen}
                                onClick={() => theme.choose(id)}
                                className="w-full rounded-lg text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring aria-pressed:ring-2 aria-pressed:ring-ring"
                            >
                                <Swatch colours={option.colours} />
                                <span className="flex h-9 items-center gap-1.5 px-2.5">
                                    <span className="truncate">
                                        {option.name}
                                    </span>
                                    {chosen && (
                                        <Check
                                            aria-hidden
                                            className="size-4 shrink-0"
                                        />
                                    )}
                                </span>
                            </button>
                            {typeof id === 'number' && (
                                <Button
                                    variant="secondary"
                                    size="icon"
                                    className="absolute top-1.5 right-1.5 size-7"
                                    aria-label={`Edit ${option.name}`}
                                    onClick={() =>
                                        onEdit({
                                            id,
                                            name: option.name,
                                            colours: option.colours,
                                        })
                                    }
                                >
                                    <Pencil />
                                </Button>
                            )}
                        </li>
                    );
                })}
            </ul>
            <Button
                variant="secondary"
                onClick={() =>
                    onEdit({ id: null, name: '', colours: theme.colours })
                }
            >
                <Paintbrush /> Make your own
            </Button>
        </section>
    );
}
