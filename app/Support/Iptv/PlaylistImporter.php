<?php

namespace App\Support\Iptv;

use App\Models\Channel;
use App\Models\Playlist;
use Generator;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

class PlaylistImporter
{
    private const int CHUNK = 500;

    public function __construct(private readonly M3uParser $parser, private readonly AddressGuard $guard, private readonly LogoFinder $logos) {}

    /** Downloads the playlist and syncs its channels. Returns the channel count. */
    public function import(Playlist $playlist): int
    {
        $lock = Cache::lock("playlist-import:{$playlist->id}", 300);

        if (! $lock->get()) {
            return $playlist->channels()->count();
        }

        $file = tmpfile();

        try {
            if ($file === false) {
                throw new StreamException('Could not create a temporary file.');
            }

            $this->download($playlist->url, $file);
            rewind($file);
            $head = (string) fread($file, 65536);
            rewind($file);

            $entries = $this->isSingleStream($head)
                ? [$this->singleEntry($playlist)]
                : $this->parser->parse($this->lines($file));

            $count = DB::transaction(fn () => $this->sync($playlist, $entries));
            $playlist->update(['imported_at' => now(), 'last_error' => null]);

            return $count;
        } catch (StreamException $e) {
            $playlist->update(['last_error' => Str::limit($e->getMessage(), 250)]);
            Log::warning('Playlist import failed.', ['playlist' => $playlist->id, 'reason' => $e->getMessage()]);

            throw $e;
        } finally {
            if (is_resource($file)) {
                fclose($file);
            }

            $lock->release();
        }
    }

    /** @param iterable<array<string, mixed>> $entries */
    private function sync(Playlist $playlist, iterable $entries): int
    {
        $token = Str::random(16);
        $now = now();
        $seen = [];
        $rows = [];
        $count = 0;
        $numbers = $playlist->channels()->pluck('number', 'key')->all();
        $lastNumber = (int) Channel::query()->max('number');

        foreach ($entries as $entry) {
            $identity = ($entry['tvg_id'] ?? '').'|'.$entry['name'];
            $copy = $seen[$identity] = ($seen[$identity] ?? 0) + 1;

            $key = sha1($identity.'|'.$copy);

            $rows[] = [
                ...$entry,
                'fallback_logo' => $this->logos->find($entry),
                'playlist_id' => $playlist->id,
                'key' => $key,
                'number' => $numbers[$key] ?? ++$lastNumber,
                'import_token' => $token,
                'position' => ++$count,
                'created_at' => $now,
                'updated_at' => $now,
            ];

            if (count($rows) === self::CHUNK) {
                $this->save($rows);
                $rows = [];
            }
        }

        $this->save($rows);

        // Throwing rolls the transaction back, so a broken download can never
        // empty a guide that was working.
        if ($count === 0) {
            throw new StreamException('No channels were found at that link. Is it an M3U playlist?');
        }

        $playlist->channels()->where('import_token', '!=', $token)->delete();

        return $count;
    }

    /** @param list<array<string, mixed>> $rows */
    private function save(array $rows): void
    {
        if ($rows === []) {
            return;
        }

        Channel::query()->upsert($rows, ['playlist_id', 'key'], [
            'import_token', 'position', 'logo', 'fallback_logo', 'groups', 'country', 'quality', 'geo_blocked', 'part_time',
            'url', 'kind', 'user_agent', 'referrer', 'updated_at',
        ]);
    }

    /** @param resource $file */
    private function download(string $url, $file): void
    {
        $upstream = (new Upstream($this->guard))->open($url, [
            'User-Agent' => 'NowStream/'.config('nowstream.version'),
            'Accept' => '*/*',
        ]);

        if ($upstream->status !== 200) {
            $upstream->close();

            throw new StreamException("The playlist server answered with error {$upstream->status}.");
        }

        $bytes = 0;

        while (($chunk = $upstream->read()) !== null) {
            $bytes += strlen($chunk);

            if ($bytes > config('nowstream.max_playlist_bytes')) {
                $upstream->close();

                throw new StreamException('That playlist is too large.');
            }

            fwrite($file, $chunk);
        }

        $upstream->close();
    }

    /** A link to one HLS stream uses the same #EXTM3U header as a channel list. */
    private function isSingleStream(string $head): bool
    {
        return str_contains($head, '#EXT-X-TARGETDURATION') || str_contains($head, '#EXT-X-STREAM-INF');
    }

    /** @return array<string, mixed> */
    private function singleEntry(Playlist $playlist): array
    {
        return [
            'name' => $playlist->name, 'tvg_id' => null, 'logo' => null, 'groups' => ';Undefined;',
            'country' => null, 'quality' => null, 'geo_blocked' => false, 'part_time' => false, 'url' => $playlist->url, 'kind' => 'hls',
            'user_agent' => null, 'referrer' => null,
        ];
    }

    /**
     * @param  resource  $file
     * @return Generator<int, string>
     */
    private function lines($file): Generator
    {
        while (($line = fgets($file)) !== false) {
            yield mb_scrub($line);
        }
    }
}
