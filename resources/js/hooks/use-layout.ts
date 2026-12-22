import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { readLayout, textSizes } from '@/lib/layout';
import type { Layout } from '@/lib/layout';

const storageKey = 'nowstream-layout';
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
    listeners.add(listener);
    window.addEventListener('storage', listener);

    return () => {
        listeners.delete(listener);
        window.removeEventListener('storage', listener);
    };
}

function save(layout: Layout | null) {
    if (layout) {
        localStorage.setItem(storageKey, JSON.stringify(layout));
    } else {
        localStorage.removeItem(storageKey);
    }

    listeners.forEach((listener) => listener());
}

/** This device's layout. Saving nothing goes back to the standard one. */
export function useLayout(): [Layout, (layout: Layout | null) => void] {
    const saved = useSyncExternalStore(
        subscribe,
        () => localStorage.getItem(storageKey),
        () => null,
    );
    const layout = useMemo(() => readLayout(saved), [saved]);

    // Every size on screen is relative to this one, dialogs included.
    useEffect(() => {
        const { style } = document.documentElement;
        style.fontSize = textSizes[layout.size];

        return () => {
            style.fontSize = '';
        };
    }, [layout.size]);

    return [layout, save];
}
