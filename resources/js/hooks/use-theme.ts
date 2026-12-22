import { useMemo, useState, useSyncExternalStore } from 'react';
import type { CSSProperties } from 'react';
import { isDark, presets, themeVariables } from '@/lib/theme';
import type { SavedTheme, ThemeColours } from '@/lib/theme';
import { cn } from '@/lib/utils';

/**
 * Themes are kept on the server for every device, but each device remembers
 * for itself which one it uses: a ready-made theme by name, or a saved one by
 * its number.
 */
const storageKey = 'nowstream-theme';
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
    listeners.add(listener);
    window.addEventListener('storage', listener);

    return () => {
        listeners.delete(listener);
        window.removeEventListener('storage', listener);
    };
}

export type Theme = ReturnType<typeof useTheme>;

export function useTheme(saved: SavedTheme[]) {
    const stored = useSyncExternalStore(
        subscribe,
        () => localStorage.getItem(storageKey),
        () => null,
    );
    const [preview, setPreview] = useState<ThemeColours | null>(null);
    const chosen =
        [...presets, ...saved].find(({ id }) => String(id) === stored) ??
        presets[0];
    const colours = preview ?? chosen.colours;

    const surface = useMemo(() => {
        const dark = isDark(colours.background);
        // The NowStream theme is the one written out in app.css.
        const variables =
            colours === presets[0].colours ? {} : themeVariables(colours);

        return {
            className: cn('tv text-foreground', dark && 'dark'),
            style: {
                ...variables,
                ...(!dark && {
                    '--logo-bar': 'currentColor',
                    '--logo-dot': '#f4b335',
                }),
                colorScheme: dark ? 'dark' : 'light',
            } as CSSProperties,
        };
    }, [colours]);

    return {
        id: chosen.id,
        colours,
        surface,
        preview: setPreview,
        choose: (id: string | number) => {
            localStorage.setItem(storageKey, String(id));
            listeners.forEach((listener) => listener());
        },
    };
}
