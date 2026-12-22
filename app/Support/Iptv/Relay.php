<?php

namespace App\Support\Iptv;

use App\Models\Channel;

/**
 * Builds and checks relay links. Only addresses this server signed can be
 * fetched, so the relay is not an open proxy for anyone who can reach it.
 */
class Relay
{
    public function link(Channel $channel, string $url): string
    {
        $encoded = rtrim(strtr(base64_encode($url), '+/', '-_'), '=');

        return "/relay/{$channel->id}/{$this->sign($channel, $encoded)}/{$encoded}";
    }

    public function open(Channel $channel, string $signature, string $encoded): ?string
    {
        if (! hash_equals($this->sign($channel, $encoded), $signature)) {
            return null;
        }

        return base64_decode(strtr($encoded, '-_', '+/'), true) ?: null;
    }

    /** Points every address inside an HLS playlist back at this server. */
    public function rewrite(Channel $channel, string $playlist, string $baseUrl): string
    {
        $lines = preg_split('/\r\n|\r|\n/', $playlist) ?: [];

        return implode("\n", array_map(function (string $line) use ($channel, $baseUrl): string {
            $line = trim($line);

            if ($line === '') {
                return $line;
            }

            if ($line[0] !== '#') {
                return $this->relayed($channel, $baseUrl, $line);
            }

            // Encryption keys, audio tracks, subtitles and init segments.
            return (string) preg_replace_callback(
                '/URI="([^"]+)"/',
                fn (array $m) => 'URI="'.$this->relayed($channel, $baseUrl, $m[1]).'"',
                $line,
            );
        }, $lines));
    }

    private function relayed(Channel $channel, string $base, string $url): string
    {
        // data: keys are already self-contained; skd: belongs to DRM systems.
        if (preg_match('/^(?!https?:)[a-z][a-z0-9+.-]*:/i', $url)) {
            return $url;
        }

        return $this->link($channel, Url::resolve($base, $url));
    }

    private function sign(Channel $channel, string $encoded): string
    {
        return substr(hash_hmac('sha256', $channel->id.'|'.$encoded, (string) config('app.key')), 0, 32);
    }
}
