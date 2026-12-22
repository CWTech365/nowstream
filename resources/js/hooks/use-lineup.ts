import { useEffect, useState } from 'react';
import { fetchChannels } from '@/lib/tv-api';
import type { Channel, Filters } from '@/lib/tv-api';

type Lineup = {
    key: string;
    channels: Channel[];
    nextPage: number | null;
    failed: boolean;
};

/** The channels matching the current filters, loaded a page at a time. */
export function useLineup(filters: Filters, version: string) {
    const key = JSON.stringify([filters, version]);
    const [lineup, setLineup] = useState<Lineup>({
        key: '',
        channels: [],
        nextPage: null,
        failed: false,
    });
    const [loadingMore, setLoadingMore] = useState(false);

    useEffect(() => {
        const controller = new AbortController();
        const [wanted] = JSON.parse(key) as [Filters];

        // Typing in the search box should not send a request per letter.
        const timer = setTimeout(
            () => {
                fetchChannels(wanted, 1, controller.signal)
                    .then((page) => setLineup({ key, failed: false, ...page }))
                    .catch(() => {
                        if (!controller.signal.aborted) {
                            setLineup({
                                key,
                                channels: [],
                                nextPage: null,
                                failed: true,
                            });
                        }
                    });
            },
            wanted.q ? 200 : 0,
        );

        return () => {
            clearTimeout(timer);
            controller.abort();
        };
    }, [key]);

    const loadMore = async (): Promise<Channel[]> => {
        if (loadingMore || lineup.nextPage === null || lineup.key !== key) {
            return [];
        }

        setLoadingMore(true);

        try {
            const page = await fetchChannels(filters, lineup.nextPage);

            setLineup((current) =>
                current.key === key
                    ? {
                          ...current,
                          channels: [...current.channels, ...page.channels],
                          nextPage: page.nextPage,
                      }
                    : current,
            );

            return page.channels;
        } catch {
            return [];
        } finally {
            setLoadingMore(false);
        }
    };

    const update = (id: number, change: Partial<Channel>) =>
        setLineup((current) => ({
            ...current,
            channels: current.channels.map((channel) =>
                channel.id === id ? { ...channel, ...change } : channel,
            ),
        }));

    return {
        channels: lineup.channels,
        loading: lineup.key !== key,
        failed: lineup.failed && lineup.key === key,
        hasMore: lineup.nextPage !== null,
        loadMore,
        update,
    };
}
