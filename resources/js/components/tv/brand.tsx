/** In a tight header the name gives way to the search box on phones. */
export function Brand({ compact = false }: { compact?: boolean }) {
    return (
        <span className="flex items-center gap-2 text-lg font-semibold tracking-tight">
            <img src="/favicon.svg" alt="" className="size-7" />
            <span className={compact ? 'sr-only md:not-sr-only' : undefined}>
                NowStream
            </span>
        </span>
    );
}
