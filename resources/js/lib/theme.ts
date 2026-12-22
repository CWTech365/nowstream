/**
 * A theme is four colours. Everything else on screen is worked out from them,
 * moving a shade lighter or darker where it would otherwise be hard to read.
 */
export type ThemeColours = {
    background: string;
    highlight: string;
    text: string;
    playing: string;
};

export type SavedTheme = { id: number; name: string; colours: ThemeColours };

export const colourParts = [
    { key: 'background', label: 'Background' },
    { key: 'highlight', label: 'Highlight' },
    { key: 'text', label: 'Text' },
    { key: 'playing', label: 'Now watching' },
] as const satisfies readonly { key: keyof ThemeColours; label: string }[];

export const presets = [
    {
        id: 'nowstream',
        name: 'NowStream',
        colours: {
            background: '#041a3a',
            highlight: '#f4b335',
            text: '#f5edd7',
            playing: '#5cc8c2',
        },
    },
    {
        id: 'daylight',
        name: 'Daylight',
        colours: {
            background: '#faf6ea',
            highlight: '#0c2c59',
            text: '#041a3a',
            playing: '#0b716c',
        },
    },
    {
        id: 'high-contrast',
        name: 'High contrast',
        colours: {
            background: '#000000',
            highlight: '#ffd500',
            text: '#ffffff',
            playing: '#4dffff',
        },
    },
    {
        id: 'old-telly',
        name: 'Old telly',
        colours: {
            background: '#2a180e',
            highlight: '#ff8f45',
            text: '#fbeedb',
            playing: '#a5d46a',
        },
    },
] as const satisfies readonly {
    id: string;
    name: string;
    colours: ThemeColours;
}[];

type Lch = { l: number; c: number; h: number };
type Rgb = [number, number, number];

export function isHex(value: string): boolean {
    return /^#[0-9a-f]{6}$/i.test(value);
}

function toRgb(hex: string): Rgb {
    return [1, 3, 5].map(
        (at) => parseInt(hex.slice(at, at + 2), 16) / 255,
    ) as Rgb;
}

function toHex(rgb: Rgb): string {
    return `#${rgb
        .map((part) =>
            Math.round(Math.min(1, Math.max(0, part)) * 255)
                .toString(16)
                .padStart(2, '0'),
        )
        .join('')}`;
}

const linear = (part: number) =>
    part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;

const gamma = (part: number) =>
    part <= 0.0031308 ? part * 12.92 : 1.055 * part ** (1 / 2.4) - 0.055;

/** OKLCH, where equal steps in lightness look equal whatever the hue. */
function toLch(hex: string): Lch {
    const [r, g, b] = toRgb(hex).map(linear) as Rgb;
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
    const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;

    return {
        l: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
        c: Math.hypot(A, B),
        h: Math.atan2(B, A),
    };
}

function fromLch({ l: lightness, c, h }: Lch): string {
    const lightnessInRange = Math.min(1, Math.max(0, lightness));
    let chroma = c;

    // Colours a screen cannot show lose strength rather than change hue.
    for (;;) {
        const A = chroma * Math.cos(h);
        const B = chroma * Math.sin(h);
        const l = (lightnessInRange + 0.3963377774 * A + 0.2158037573 * B) ** 3;
        const m = (lightnessInRange - 0.1055613458 * A - 0.0638541728 * B) ** 3;
        const s = (lightnessInRange - 0.0894841775 * A - 1.291485548 * B) ** 3;
        const rgb: Rgb = [
            4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
            -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
            -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
        ];

        if (
            chroma < 0.002 ||
            rgb.every((part) => part >= -0.0005 && part <= 1.0005)
        ) {
            return toHex(rgb.map(gamma) as Rgb);
        }

        chroma -= 0.002;
    }
}

function luminance(hex: string): number {
    const [r, g, b] = toRgb(hex).map(linear) as Rgb;

    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** The WCAG contrast ratio, from 1 (the same) to 21 (black on white). */
export function contrast(a: string, b: string): number {
    const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);

    return (light + 0.05) / (dark + 0.05);
}

const worst = (colour: string, against: string[]) =>
    Math.min(...against.map((other) => contrast(colour, other)));

const mix = (a: string, b: string, amount: number) => {
    const [from, to] = [toRgb(a), toRgb(b)];

    return toHex(from.map((part, i) => part + (to[i] - part) * amount) as Rgb);
};

const shade = (hex: string, step: number) => {
    const colour = toLch(hex);

    return fromLch({ ...colour, l: colour.l + step });
};

/** The nearest shade of a colour that stands out enough from all the others. */
function readable(colour: string, against: string[], ratio: number): string {
    if (worst(colour, against) >= ratio) {
        return colour;
    }

    for (let step = 0.01; step <= 1; step += 0.01) {
        const candidates = [shade(colour, step), shade(colour, -step)]
            .filter((candidate) => worst(candidate, against) >= ratio)
            .sort((a, b) => worst(b, against) - worst(a, against));

        if (candidates[0]) {
            return candidates[0];
        }
    }

    return bestOf(['#ffffff', '#000000'], against);
}

const bestOf = (colours: string[], against: string[]) =>
    colours.reduce((best, colour) =>
        worst(colour, against) > worst(best, against) ? colour : best,
    );

/** What to write on top of a filled button or row. */
function onTopOf(fill: string, preferred: string[]): string {
    const best = bestOf(preferred, [fill]);

    return contrast(best, fill) >= 4.5
        ? best
        : bestOf(['#ffffff', '#000000'], [fill]);
}

export function isDark(background: string): boolean {
    return contrast(background, '#ffffff') > contrast(background, '#000000');
}

function surfaces(background: string) {
    const dark = isDark(background);
    const lift = (inDark: number, inLight: number) =>
        shade(background, dark ? inDark : inLight);

    return {
        card: lift(0.045, 0.02),
        popover: lift(0.065, 0.02),
        muted: lift(0.08, -0.035),
        secondary: lift(0.11, -0.055),
        accent: lift(0.15, -0.075),
        border: lift(0.17, -0.12),
        'guide-from': lift(0.075, 0.02),
        'guide-to': background,
    };
}

export type ThemeProblem = {
    message: string;
    fixed: ThemeColours;
};

/** Colours picked by hand that would be hard to see, with a nearby fix. */
export function findProblems(colours: ThemeColours): ThemeProblem[] {
    const problems: ThemeProblem[] = [];
    const behind = ({ background }: ThemeColours) => {
        const { accent, 'guide-from': top } = surfaces(background);

        return [background, top, accent];
    };

    if (worst(colours.text, behind(colours)) < 4.5) {
        const fixed = { ...colours };
        const away = isDark(colours.background) ? -0.01 : 0.01;

        // A mid-tone background leaves no readable text, so it has to move too.
        while (
            worst(
                bestOf(['#ffffff', '#000000'], behind(fixed)),
                behind(fixed),
            ) < 4.5
        ) {
            fixed.background = shade(fixed.background, away);
        }

        fixed.text = readable(colours.text, behind(fixed), 4.5);
        problems.push({
            message: 'The text is hard to read on this background.',
            fixed,
        });
    }

    if (worst(colours.highlight, behind(colours).slice(0, 2)) < 3) {
        problems.push({
            message:
                'The highlight is hard to see, so it may not be clear which channel is selected.',
            fixed: {
                ...colours,
                highlight: readable(
                    colours.highlight,
                    behind(colours).slice(0, 2),
                    3,
                ),
            },
        });
    }

    return problems;
}

/** Every colour variable the guide and player use. */
export function themeVariables({
    background,
    highlight,
    text,
    playing,
}: ThemeColours): Record<`--${string}`, string> {
    const dark = isDark(background);
    const surface = surfaces(background);
    const guide = [surface['guide-from'], background];
    const everywhere = [background, ...Object.values(surface)].filter(
        (colour) => colour !== surface.border,
    );
    const onHighlight = onTopOf(highlight, [background, text]);
    const brand = readable(highlight, everywhere, 4.5);
    const danger = dark ? '#c2382f' : '#b32f27';

    const tokens: Record<string, string> = {
        background,
        foreground: text,
        ...surface,
        'card-foreground': text,
        'popover-foreground': text,
        'secondary-foreground': text,
        'accent-foreground': text,
        primary: highlight,
        'primary-foreground': onHighlight,
        'muted-foreground': readable(
            mix(text, background, 0.28),
            everywhere,
            4.5,
        ),
        destructive: danger,
        'destructive-foreground': readable('#e8695f', everywhere, 4.5),
        input: readable(
            mix(background, text, 0.4),
            [background, surface.card, surface['guide-from']],
            3,
        ),
        ring: readable(highlight, [background, surface.card], 3),
        brand,
        'brand-hover': shade(brand, dark ? 0.06 : -0.06),
        'brand-foreground': onTopOf(brand, [background, text]),
        'channel-playing': readable(playing, guide, 4.5),
        'channel-focus': highlight,
        'channel-focus-foreground': onHighlight,
        'channel-unavailable': readable(
            mix(text, background, 0.42),
            guide,
            4.5,
        ),
        favourite: readable(dark ? '#ff8f8f' : '#b93a42', guide, 3),
        'player-scrim': dark ? shade(background, -0.05) : background,
    };

    return Object.fromEntries(
        Object.entries(tokens).map(([name, value]) => [`--${name}`, value]),
    );
}

/** A theme as one line of text, to send to someone or type on another device. */
export function toCode(name: string, colours: ThemeColours): string {
    return [
        'NS1',
        ...colourParts.map(({ key }) => colours[key].slice(1).toLowerCase()),
        name.trim(),
    ].join('-');
}

export function fromCode(
    code: string,
): { name: string; colours: ThemeColours } | null {
    const match =
        /^NS1-([0-9a-f]{6})-([0-9a-f]{6})-([0-9a-f]{6})-([0-9a-f]{6})(?:-(.*))?$/i.exec(
            code.trim(),
        );

    if (!match) {
        return null;
    }

    const [, background, highlight, text, playing, name = ''] = match;

    return {
        name: name.trim().slice(0, 40),
        colours: {
            background: `#${background.toLowerCase()}`,
            highlight: `#${highlight.toLowerCase()}`,
            text: `#${text.toLowerCase()}`,
            playing: `#${playing.toLowerCase()}`,
        },
    };
}

/** Hue 0 to 360, the others 0 to 100: what the sliders in the editor move. */
export type Hsl = { h: number; s: number; l: number };

export function toHsl(hex: string): Hsl {
    const [r, g, b] = toRgb(hex);
    const max = Math.max(r, g, b);
    const range = max - Math.min(r, g, b);
    const l = max - range / 2;
    const h =
        range === 0
            ? 0
            : max === r
              ? ((g - b) / range + 6) % 6
              : max === g
                ? (b - r) / range + 2
                : (r - g) / range + 4;

    return {
        h: h * 60,
        s: range === 0 ? 0 : (range / (1 - Math.abs(2 * l - 1))) * 100,
        l: l * 100,
    };
}

export function fromHsl({ h, s, l }: Hsl): string {
    const reach = (s / 100) * Math.min(l / 100, 1 - l / 100);
    const part = (offset: number) => {
        const k = (offset + h / 30) % 12;

        return l / 100 - reach * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    };

    return toHex([part(0), part(8), part(4)]);
}
