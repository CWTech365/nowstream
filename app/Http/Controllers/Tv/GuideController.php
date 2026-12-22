<?php

namespace App\Http\Controllers\Tv;

use App\Http\Controllers\Controller;
use App\Models\Channel;
use App\Models\Playlist;
use App\Support\Iptv\PlaylistImporter;
use App\Support\Iptv\Relay;
use App\Support\Iptv\StreamException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

class GuideController extends Controller
{
    private const int PER_PAGE = 100;

    /** Categories and countries, with how many channels each has. */
    public function index(PlaylistImporter $importer): JsonResponse
    {
        $categories = [];

        foreach (Channel::query()->selectRaw('"groups", count(*) as total')->groupBy('groups')->toBase()->get() as $row) {
            foreach (array_filter(explode(';', $row->groups)) as $name) {
                $categories[$name] = ($categories[$name] ?? 0) + $row->total;
            }
        }

        ksort($categories, SORT_NATURAL | SORT_FLAG_CASE);
        $this->refreshStalePlaylists($importer);

        return response()->json([
            'total' => array_sum(Playlist::query()->withCount('channels')->pluck('channels_count')->all()),
            'categories' => array_map(
                fn (string|int $name, int $total) => ['name' => (string) $name, 'total' => $total],
                array_keys($categories),
                $categories,
            ),
            'countries' => Channel::query()->whereNotNull('country')
                ->selectRaw('country as code, count(*) as total')
                ->groupBy('country')->orderBy('country')->toBase()->get(),
        ]);
    }

    public function channels(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'q' => ['nullable', 'string', 'max:100'],
            'category' => ['nullable', 'string', 'max:100'],
            'country' => ['nullable', 'string', 'size:2'],
            'list' => ['nullable', 'in:favourites,recent'],
            'working' => ['nullable', 'boolean'],
            'page' => ['nullable', 'integer', 'min:1'],
        ]);
        $page = (int) ($filters['page'] ?? 1);
        $list = $filters['list'] ?? null;

        $channels = Channel::query()
            // instr() instead of LIKE: SQLite would treat % and _ as wildcards.
            ->when($filters['q'] ?? null, fn ($query, $q) => $query->whereRaw('instr(lower(name), ?) > 0', [strtolower($q)]))
            ->when($filters['category'] ?? null, fn ($query, $name) => $query->whereRaw('instr("groups", ?) > 0', [";{$name};"]))
            ->when($filters['country'] ?? null, fn ($query, $code) => $query->where('country', $code))
            ->when($filters['working'] ?? false, fn ($query) => $query->whereNull('failed_at'))
            ->when($list === 'favourites', fn ($query) => $query->where('favourite', true))
            ->when($list === 'recent', fn ($query) => $query->whereNotNull('watched_at')->latest('watched_at'))
            ->orderBy('playlist_id')->orderBy('position')
            ->offset(($page - 1) * self::PER_PAGE)->limit(self::PER_PAGE + 1)->get();

        return response()->json([
            'channels' => $channels->take(self::PER_PAGE)->map->toGuide()->values(),
            'nextPage' => $channels->count() > self::PER_PAGE ? $page + 1 : null,
        ]);
    }

    /** Finds a channel by the number typed on the remote. */
    public function number(int $number): JsonResponse
    {
        return response()->json(Channel::query()->where('number', $number)->firstOrFail()->toGuide());
    }

    /** What the player needs to start: the direct link and the relayed one. */
    public function play(Channel $channel, Relay $relay): JsonResponse
    {
        return response()->json([
            'kind' => $channel->kind,
            'direct' => $channel->requiresHeaders() || $channel->needs_relay ? null : $channel->url,
            // DASH manifests build segment addresses in the browser, which a
            // signed relay cannot follow, so those channels only play directly.
            'relay' => $channel->kind === 'dash' ? null : $relay->link($channel, $channel->url),
        ]);
    }

    public function favourite(Request $request, Channel $channel): Response
    {
        $channel->update(['favourite' => $request->validate(['on' => ['required', 'boolean']])['on']]);

        return response()->noContent();
    }

    /** The player reports what worked, so dead channels can be marked and skipped. */
    public function report(Request $request, Channel $channel): Response
    {
        $data = $request->validate(['ok' => ['required', 'boolean'], 'relayed' => ['required', 'boolean']]);

        $channel->update($data['ok']
            ? ['failed_at' => null, 'watched_at' => now(), 'needs_relay' => $data['relayed']]
            : ['failed_at' => now(), 'needs_relay' => false]);

        return response()->noContent();
    }

    private function refreshStalePlaylists(PlaylistImporter $importer): void
    {
        $stale = Playlist::query()->get()->filter->isStale();

        if ($stale->isEmpty()) {
            return;
        }

        defer(function () use ($stale, $importer): void {
            foreach ($stale as $playlist) {
                try {
                    $importer->import($playlist);
                } catch (StreamException) {
                    // Recorded on the playlist; the existing channels stay.
                }
            }
        });
    }
}
