<?php

namespace App\Support\Iptv;

use Generator;

/**
 * Reads extended M3U playlists one line at a time, so a 10,000+ channel list
 * never has to sit in memory. Understands #EXTINF attributes, #EXTGRP, and the
 * #EXTVLCOPT header options VLC honours.
 */
class M3uParser
{
    /**
     * @param  iterable<string>  $lines
     * @return Generator<int, array{name: string, tvg_id: ?string, logo: ?string, groups: string, country: ?string, quality: ?string, geo_blocked: bool, part_time: bool, url: string, kind: string, user_agent: ?string, referrer: ?string}>
     */
    public function parse(iterable $lines): Generator
    {
        $entry = null;

        foreach ($lines as $line) {
            $line = trim(preg_replace('/^\xEF\xBB\xBF/', '', $line) ?? $line);

            if ($line === '') {
                continue;
            }

            if (str_starts_with($line, '#EXTINF:')) {
                $entry = $this->readInfo(substr($line, 8));
            } elseif ($entry !== null && preg_match('/^#EXTVLCOPT:(http-user-agent|http-referrer)=(.+)$/i', $line, $m)) {
                $entry[strtolower($m[1]) === 'http-user-agent' ? 'user_agent' : 'referrer'] = trim($m[2]);
            } elseif ($entry !== null && preg_match('/^#EXTGRP:(.+)$/i', $line, $m)) {
                $entry['groups'] = $this->groups($m[1]);
            } elseif ($line[0] !== '#') {
                if ($entry !== null && preg_match('#^https?://#i', $line)) {
                    yield [...$entry, 'url' => $line, 'kind' => self::kind($line)];
                }

                $entry = null;
            }
        }
    }

    /** Which browser engine can play this URL. */
    public static function kind(string $url): string
    {
        $path = strtolower((string) parse_url($url, PHP_URL_PATH));

        return match (true) {
            str_ends_with($path, '.mpd') => 'dash',
            str_ends_with($path, '.ts') => 'mpegts',
            str_ends_with($path, '.flv') => 'flv',
            (bool) preg_match('/\.(mp4|webm|ogg|ogv|mp3|aac)$/', $path) => 'file',
            default => 'hls',
        };
    }

    /** @return array<string, string|bool|null> */
    private function readInfo(string $info): array
    {
        preg_match_all('/([A-Za-z0-9_-]+)="([^"]*)"/', $info, $matches, PREG_SET_ORDER);
        $attributes = [];

        foreach ($matches as $match) {
            $attributes[strtolower($match[1])] = trim($match[2]);
        }

        // Attribute values may contain commas, so drop them before splitting.
        $rest = preg_replace('/[A-Za-z0-9_-]+="[^"]*"/', '', $info) ?? $info;
        $comma = strpos($rest, ',');
        $name = $comma === false ? '' : trim(substr($rest, $comma + 1));
        $name = $name !== '' ? $name : ($attributes['tvg-name'] ?? 'Unnamed channel');
        $quality = null;

        if (preg_match('/\s*\((\d{3,4}[pi])\)/', $name, $m)) {
            $quality = $m[1];
            $name = trim(str_replace($m[0], '', $name));
        }

        // iptv-org marks these in the name, as in "BBC One [Geo-blocked]".
        $geoBlocked = stripos($name, '[Geo-blocked]') !== false;
        $partTime = stripos($name, '[Not 24/7]') !== false;
        $name = trim((string) preg_replace('/\s*\[(Geo-blocked|Not 24\/7)\]/i', '', $name));

        $tvgId = ($attributes['tvg-id'] ?? '') ?: null;
        $logo = $attributes['tvg-logo'] ?? '';

        return [
            'name' => mb_substr($name, 0, 255),
            'tvg_id' => $tvgId === null ? null : mb_substr($tvgId, 0, 255),
            'logo' => preg_match('#^https?://#i', $logo) ? $logo : null,
            'groups' => $this->groups($attributes['group-title'] ?? ''),
            'country' => $tvgId !== null && preg_match('/\.([a-z]{2})(?:@|$)/', $tvgId, $m) ? $m[1] : null,
            'quality' => $quality,
            'geo_blocked' => $geoBlocked,
            'part_time' => $partTime,
            'user_agent' => ($attributes['http-user-agent'] ?? '') ?: null,
            'referrer' => ($attributes['http-referrer'] ?? '') ?: null,
        ];
    }

    /** Stored as ";News;Sports;" so one group can be matched exactly. */
    private function groups(string $value): string
    {
        $groups = array_filter(array_map('trim', explode(';', $value)));

        return ';'.mb_substr(implode(';', $groups ?: ['Undefined']), 0, 250).';';
    }
}
