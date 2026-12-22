export type Channel = {
    id: number;
    number: number;
    name: string;
    logo: string | null;
    fallbackLogo: string | null;
    groups: string[];
    country: string | null;
    quality: string | null;
    geoBlocked: boolean;
    partTime: boolean;
    favourite: boolean;
    failed: boolean;
};

export type StreamKind = 'hls' | 'dash' | 'mpegts' | 'flv' | 'file';

export type Playback = {
    kind: StreamKind;
    direct: string | null;
    relay: string | null;
};

export type Guide = {
    total: number;
    categories: { name: string; total: number }[];
    countries: { code: string; total: number }[];
};

export type Filters = {
    q: string;
    category: string;
    country: string;
    list: '' | 'favourites' | 'recent';
    working: boolean;
};

export type Playlist = {
    id: number;
    name: string;
    host: string | null;
    channels: number;
    error: string | null;
    importedAt: string | null;
};

export type Network = { shared: boolean; addresses: string[] };

async function getJson<T>(url: string, signal?: AbortSignal): Promise<T> {
    const response = await fetch(url, {
        signal,
        headers: { Accept: 'application/json' },
    });

    if (!response.ok) {
        throw new Error(`Request failed (${response.status})`);
    }

    return (await response.json()) as T;
}

async function post(url: string, body: object): Promise<void> {
    const token = /(?:^|; )XSRF-TOKEN=([^;]+)/.exec(document.cookie)?.[1];

    await fetch(url, {
        method: 'POST',
        headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
            'X-XSRF-TOKEN': token ? decodeURIComponent(token) : '',
        },
        body: JSON.stringify(body),
    });
}

export function fetchGuide(): Promise<Guide> {
    return getJson('/guide');
}

export function fetchChannels(
    filters: Filters,
    page: number,
    signal?: AbortSignal,
): Promise<{ channels: Channel[]; nextPage: number | null }> {
    const query = new URLSearchParams({ page: String(page) });

    for (const key of ['q', 'category', 'country', 'list'] as const) {
        if (filters[key]) {
            query.set(key, filters[key]);
        }
    }

    if (filters.working) {
        query.set('working', '1');
    }

    return getJson(`/guide/channels?${query}`, signal);
}

export function fetchChannelByNumber(number: number): Promise<Channel> {
    return getJson(`/guide/numbers/${number}`);
}

export function fetchPlayback(
    id: number,
    signal: AbortSignal,
): Promise<Playback> {
    return getJson(`/guide/channels/${id}/play`, signal);
}

export function saveFavourite(id: number, on: boolean): Promise<void> {
    return post(`/channels/${id}/favourite`, { on });
}

export function reportPlayback(
    id: number,
    ok: boolean,
    relayed: boolean,
): Promise<void> {
    return post(`/channels/${id}/report`, { ok, relayed });
}

const regionNames =
    typeof Intl.DisplayNames === 'function'
        ? new Intl.DisplayNames(['en'], { type: 'region' })
        : null;

export function countryName(code: string): string {
    // iptv-org uses "uk", which is not the ISO code.
    const iso = code === 'uk' ? 'GB' : code.toUpperCase();

    try {
        return regionNames?.of(iso) ?? iso;
    } catch {
        return iso;
    }
}

/** Country, quality and anything worth knowing before tuning in. */
export function describeChannel(channel: Channel): string {
    return [
        channel.country && countryName(channel.country),
        channel.quality,
        channel.geoBlocked && 'Geo-blocked',
        channel.partTime && 'Not 24/7',
    ]
        .filter(Boolean)
        .join(', ');
}
