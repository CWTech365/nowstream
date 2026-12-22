/** How the guide is laid out. Each device keeps its own, as a TV is not a phone. */
export const layoutChoices = {
    channels: ['list', 'grid', 'compact'],
    preview: ['right', 'left', 'top', 'hidden'],
    categories: ['side', 'top', 'hidden'],
    size: ['small', 'normal', 'large', 'huge'],
} as const;

export const layoutDetails = ['numbers', 'logos', 'details', 'clock'] as const;

type Choices = typeof layoutChoices;

export type Layout = {
    [Key in keyof Choices]: Choices[Key][number];
} & {
    show: Record<(typeof layoutDetails)[number], boolean>;
    /** Categories the viewer has moved, first to last. The rest follow. */
    order: string[];
    without: string[];
};

export const standardLayout: Layout = {
    channels: 'list',
    preview: 'right',
    categories: 'side',
    size: 'normal',
    show: { numbers: true, logos: true, details: true, clock: true },
    order: [],
    without: [],
};

export const textSizes: Record<Layout['size'], string> = {
    small: '87.5%',
    normal: '100%',
    large: '125%',
    huge: '150%',
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value);

const names = (value: unknown): string[] =>
    Array.isArray(value)
        ? [...new Set(value.filter((name) => typeof name === 'string'))]
        : [];

/** Reads a saved layout, using the standard for anything missing or unknown. */
export function readLayout(saved: string | null): Layout {
    let parsed: unknown;

    try {
        parsed = JSON.parse(saved ?? '{}');
    } catch {
        return standardLayout;
    }

    if (!isRecord(parsed)) {
        return standardLayout;
    }

    const values = parsed;
    const show = isRecord(values.show) ? values.show : {};
    const pick = <Key extends keyof Choices>(key: Key) =>
        (layoutChoices[key] as readonly unknown[]).includes(values[key])
            ? (values[key] as Layout[Key])
            : standardLayout[key];

    return {
        channels: pick('channels'),
        preview: pick('preview'),
        categories: pick('categories'),
        size: pick('size'),
        show: Object.fromEntries(
            layoutDetails.map((detail) => [detail, show[detail] !== false]),
        ) as Layout['show'],
        order: names(values.order),
        without: names(values.without),
    };
}

/**
 * What fits the screen. A phone has no room beside the list, and always shows
 * the picture because there is no other way to watch.
 */
export function fitLayout(layout: Layout, wide: boolean): Layout {
    return wide
        ? layout
        : {
              ...layout,
              preview: 'top',
              categories: layout.categories === 'hidden' ? 'hidden' : 'top',
          };
}

/** All categories in the viewer's order; ones never moved keep their place after. */
export function inOrder<Category extends { name: string }>(
    categories: Category[],
    order: string[],
): Category[] {
    const place = (name: string) => {
        const index = order.indexOf(name);

        return index === -1 ? order.length : index;
    };

    return [...categories].sort((a, b) => place(a.name) - place(b.name));
}

/** The new order after moving one category to another place in the list. */
export function moveTo(all: string[], name: string, place: number): string[] {
    const others = all.filter((other) => other !== name);

    others.splice(Math.max(0, place), 0, name);

    return others;
}
