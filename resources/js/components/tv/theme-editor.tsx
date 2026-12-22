import { router } from '@inertiajs/react';
import { Heart, Play, TriangleAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { KeyboardEvent } from 'react';
import InputError from '@/components/input-error';
import { Button } from '@/components/ui/button';
import {
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { Theme } from '@/hooks/use-theme';
import {
    colourParts,
    findProblems,
    fromCode,
    fromHsl,
    isHex,
    toCode,
    toHsl,
} from '@/lib/theme';
import type { Hsl, SavedTheme, ThemeColours } from '@/lib/theme';
import { destroy, store, update } from '@/routes/themes';

export type ThemeDraft = {
    id: number | null;
    name: string;
    colours: ThemeColours;
};

const sliders = [
    { key: 'h', label: 'Colour', max: 360 },
    { key: 's', label: 'Strength', max: 100 },
    { key: 'l', label: 'Brightness', max: 100 },
] as const;

/** Up and down leave a slider, so a TV remote does not get stuck on it. */
function leaveSlider(event: KeyboardEvent<HTMLElement>) {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    const target = event.target as HTMLElement;

    if (!step || !target.matches('input[type=range]')) {
        return;
    }

    event.preventDefault();
    const stops = [
        ...event.currentTarget.querySelectorAll<HTMLElement>(
            'button:not(:disabled), input',
        ),
    ];
    stops[stops.indexOf(target) + step]?.focus();
}

function Preview() {
    return (
        <div
            aria-hidden
            className="space-y-0.5 rounded-md border bg-linear-to-b from-guide-from to-guide-to p-2 text-sm"
        >
            <p className="flex items-center gap-3 rounded-md px-3 py-2">
                <span className="text-muted-foreground tabular-nums">101</span>
                <span className="flex-1 font-medium">City News</span>
                <Heart className="size-4 fill-current text-favourite" />
            </p>
            <p className="flex items-center gap-3 rounded-md bg-channel-focus px-3 py-2 text-channel-focus-foreground">
                <span className="tabular-nums">102</span>
                <span className="flex-1 font-medium">Harbour Sport</span>
                <span className="text-xs">Selected</span>
            </p>
            <p className="flex items-center gap-3 rounded-md px-3 py-2 shadow-[inset_4px_0_var(--channel-playing)]">
                <span className="text-muted-foreground tabular-nums">103</span>
                <span className="flex-1 font-medium">Retro Movies</span>
                <span className="flex items-center gap-1 text-xs font-semibold text-channel-playing">
                    <Play className="size-3 fill-current" /> Watching
                </span>
            </p>
        </div>
    );
}

export function ThemeEditor({
    draft,
    theme,
    onClose,
}: {
    draft: ThemeDraft;
    theme: Theme;
    onClose: () => void;
}) {
    const [name, setName] = useState(draft.name);
    const [colours, setColours] = useState(draft.colours);
    const [part, setPart] = useState<keyof ThemeColours>('background');
    // Kept beside the colour because grey has no hue for the slider to return to.
    const [hsl, setHsl] = useState<Hsl>(() => toHsl(draft.colours.background));
    const [hexText, setHexText] = useState<string>(draft.colours.background);
    const [codeText, setCodeText] = useState<string | null>(null);
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [busy, setBusy] = useState(false);
    const [confirming, setConfirming] = useState(false);
    const problems = findProblems(colours);
    const { preview } = theme;

    useEffect(() => {
        preview(colours);

        return () => preview(null);
    }, [colours, preview]);

    const show = (next: ThemeColours, nextPart = part) => {
        setColours(next);
        setPart(nextPart);
        setHsl(toHsl(next[nextPart]));
        setHexText(next[nextPart]);
    };

    const slide = (change: Partial<Hsl>) => {
        const next = { ...hsl, ...change };
        const hex = fromHsl(next);
        setHsl(next);
        setHexText(hex);
        setColours({ ...colours, [part]: hex });
    };

    const options = {
        preserveScroll: true,
        preserveState: true,
        onStart: () => setBusy(true),
        onError: setErrors,
        onFinish: () => setBusy(false),
    };

    const save = () => {
        const data = { name: name.trim() || 'My theme', colours };

        if (draft.id !== null) {
            const { id } = draft;
            router.put(update.url(id), data, {
                ...options,
                onSuccess: () => {
                    theme.choose(id);
                    onClose();
                },
            });

            return;
        }

        router.post(store.url(), data, {
            ...options,
            onSuccess: ({ props }) => {
                const added = (props.themes as SavedTheme[]).at(-1);

                if (added) {
                    theme.choose(added.id);
                }

                onClose();
            },
        });
    };

    return (
        <form
            className="space-y-4"
            onKeyDown={leaveSlider}
            onSubmit={(event) => {
                event.preventDefault();
                save();
            }}
        >
            <DialogHeader>
                <DialogTitle>
                    {draft.id === null ? 'Make a theme' : 'Edit theme'}
                </DialogTitle>
                <DialogDescription>
                    Pick four colours. NowStream works out the rest.
                </DialogDescription>
            </DialogHeader>

            <Preview />

            <div
                role="group"
                aria-label="Colour to change"
                className="grid grid-cols-2 gap-2 sm:grid-cols-4"
            >
                {colourParts.map(({ key, label }) => (
                    <button
                        key={key}
                        type="button"
                        aria-pressed={key === part}
                        onClick={() => show(colours, key)}
                        className="flex items-center gap-2 rounded-md border p-2 text-left text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring aria-pressed:border-ring aria-pressed:bg-accent aria-pressed:font-semibold sm:flex-col sm:text-center"
                    >
                        <span
                            className="size-6 shrink-0 rounded-full border border-input"
                            style={{ backgroundColor: colours[key] }}
                        />
                        {label}
                    </button>
                ))}
            </div>

            <div className="space-y-3">
                {sliders.map(({ key, label, max }) => (
                    <label key={key} className="block space-y-1.5 text-sm">
                        {label}
                        <input
                            type="range"
                            min={0}
                            max={max}
                            step={key === 'h' ? 3 : 1}
                            value={Math.round(hsl[key])}
                            onChange={(event) =>
                                slide({ [key]: Number(event.target.value) })
                            }
                            style={{
                                backgroundImage: `linear-gradient(to right, ${Array.from(
                                    { length: 13 },
                                    (_, stop) =>
                                        fromHsl({
                                            ...(key === 'h'
                                                ? { h: 0, s: 85, l: 55 }
                                                : hsl),
                                            [key]: (stop / 12) * max,
                                        }),
                                ).join(', ')})`,
                            }}
                            className="theme-slider"
                        />
                    </label>
                ))}
                <div className="flex items-center gap-2">
                    <Label htmlFor="theme-hex">Colour code</Label>
                    <Input
                        id="theme-hex"
                        value={hexText}
                        maxLength={7}
                        spellCheck={false}
                        autoComplete="off"
                        aria-invalid={!isHex(hexText) || undefined}
                        onChange={(event) => {
                            const hex = event.target.value.trim();
                            setHexText(hex);

                            if (isHex(hex)) {
                                show({ ...colours, [part]: hex.toLowerCase() });
                            }
                        }}
                        className="w-28 font-mono"
                    />
                </div>
            </div>

            {problems.map(({ message, fixed }) => (
                <div
                    key={message}
                    role="status"
                    // Its own colours, because the theme may be unreadable.
                    className="flex items-center gap-3 rounded-md bg-[#fff3cd] p-3 text-sm text-[#3d2c00]"
                >
                    <TriangleAlert aria-hidden className="size-5 shrink-0" />
                    <span className="flex-1">{message}</span>
                    <button
                        type="button"
                        onClick={() => show(fixed)}
                        className="rounded-md bg-[#3d2c00] px-3 py-1.5 font-semibold text-[#fff3cd] outline-none focus-visible:ring-2 focus-visible:ring-[#3d2c00] focus-visible:ring-offset-2"
                    >
                        Fix it
                    </button>
                </div>
            ))}

            <div className="space-y-1.5">
                <Label htmlFor="theme-name">Name</Label>
                <Input
                    id="theme-name"
                    value={name}
                    maxLength={40}
                    placeholder="My theme"
                    onChange={(event) => setName(event.target.value)}
                />
                <InputError message={errors.name} />
            </div>

            <div className="space-y-1.5">
                <Label htmlFor="theme-code">Theme code</Label>
                <Input
                    id="theme-code"
                    spellCheck={false}
                    autoComplete="off"
                    value={codeText ?? toCode(name || 'My theme', colours)}
                    onFocus={(event) => event.target.select()}
                    onBlur={() => setCodeText(null)}
                    onChange={(event) => {
                        const pasted = fromCode(event.target.value);
                        setCodeText(event.target.value);

                        if (pasted) {
                            show(pasted.colours);
                            setName(pasted.name || name);
                        }
                    }}
                    aria-describedby="theme-code-help"
                    className="font-mono text-xs"
                />
                <p
                    id="theme-code-help"
                    className="text-xs text-muted-foreground"
                >
                    {codeText !== null && !fromCode(codeText)
                        ? 'That is not a complete theme code yet.'
                        : 'Copy this to share your theme, or paste someone else’s here.'}
                </p>
            </div>

            <InputError
                message={
                    Object.entries(errors).find(([key]) => key !== 'name')?.[1]
                }
            />

            <div className="flex flex-wrap gap-2">
                <Button type="submit" disabled={busy}>
                    Save theme
                </Button>
                <Button
                    type="button"
                    variant="secondary"
                    onClick={() => show(draft.colours)}
                >
                    Undo changes
                </Button>
                <Button type="button" variant="ghost" onClick={onClose}>
                    Cancel
                </Button>
                {draft.id !== null && (
                    <Button
                        type="button"
                        variant={confirming ? 'destructive' : 'ghost'}
                        disabled={busy}
                        className="ml-auto"
                        onClick={() =>
                            confirming
                                ? router.delete(destroy.url(draft.id!), {
                                      ...options,
                                      onSuccess: onClose,
                                  })
                                : setConfirming(true)
                        }
                    >
                        {confirming ? 'Delete for every device?' : 'Delete'}
                    </Button>
                )}
            </div>
        </form>
    );
}
