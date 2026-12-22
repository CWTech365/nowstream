<?php

namespace App\Support\Iptv;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Str;
use Throwable;

/**
 * Finds a second public logo for channels whose own is hosted on Imgur, which
 * does not serve the UK, or is missing altogether. Entirely optional: if the
 * sources cannot be reached the guide shows initials instead.
 */
class LogoFinder
{
    private const string LOGO_API = 'https://iptv-org.github.io/api/logos.json';

    private const string LOGO_TREE = 'https://api.github.com/repos/tv-logo/tv-logos/git/trees/main?recursive=1';

    private const string LOGO_FILES = 'https://raw.githubusercontent.com/tv-logo/tv-logos/main/';

    /** @var array{channels: array<string, string>, files: array<string, string>}|null */
    private ?array $index = null;

    public function __construct(private readonly AddressGuard $guard) {}

    /** @param array<string, mixed> $entry A parsed playlist entry. */
    public function find(array $entry): ?string
    {
        if ($entry['logo'] !== null && ! str_contains($entry['logo'], 'imgur.com')) {
            return null;
        }

        $this->index ??= $this->index();
        $channel = explode('@', $entry['tvg_id'] ?? '')[0];

        if (isset($this->index['channels'][$channel])) {
            return $this->index['channels'][$channel];
        }

        if ($entry['country'] === null) {
            return null;
        }

        $name = self::slug($entry['name']);
        $base = preg_replace('/-(hd|sd|fhd|uhd|4k)$/', '', $name);

        foreach ([$name, $base, "{$base}-hd"] as $candidate) {
            if ($path = $this->index['files']["{$candidate}-{$entry['country']}"] ?? null) {
                return self::LOGO_FILES.implode('/', array_map(rawurlencode(...), explode('/', $path)));
            }
        }

        return null;
    }

    /** @return array{channels: array<string, string>, files: array<string, string>} */
    private function index(): array
    {
        $empty = ['channels' => [], 'files' => []];

        if (! config('nowstream.find_logos')) {
            return $empty;
        }

        if ($cached = Cache::get('logo-index')) {
            return $cached;
        }

        try {
            $index = $empty;

            foreach ($this->fetch(self::LOGO_API) as $logo) {
                if (! str_contains($logo['url'], 'imgur.com') && preg_match('#^https?://#i', $logo['url'])) {
                    $index['channels'][$logo['channel']] ??= $logo['url'];
                }
            }

            foreach ($this->fetch(self::LOGO_TREE)['tree'] ?? [] as $file) {
                if (preg_match('#^countries/.+/([^/]+)\.png$#', $file['path'], $m)) {
                    $index['files'][$m[1]] ??= $file['path'];
                }
            }

            Cache::put('logo-index', $index, now()->addWeek());

            return $index;
        } catch (Throwable $e) {
            report($e);

            return $empty;
        }
    }

    /** @return array<mixed> */
    private function fetch(string $url): array
    {
        $upstream = (new Upstream($this->guard))->open($url, ['User-Agent' => 'NowStream']);

        if ($upstream->status !== 200) {
            $upstream->close();

            throw new StreamException("{$url} answered with error {$upstream->status}.");
        }

        return json_decode($upstream->readAll(50 * 1024 * 1024), true, flags: JSON_THROW_ON_ERROR);
    }

    private static function slug(string $name): string
    {
        $name = str_replace(['&', '+'], [' and ', ' plus '], Str::lower(Str::ascii($name)));

        return trim((string) preg_replace('/[^a-z0-9]+/', '-', $name), '-');
    }
}
