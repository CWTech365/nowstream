<?php

namespace App\Http\Controllers\Tv;

use App\Http\Controllers\Controller;
use App\Models\Channel;
use App\Support\Iptv\AddressGuard;
use App\Support\Iptv\Relay;
use App\Support\Iptv\StreamException;
use App\Support\Iptv\Upstream;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class RelayController extends Controller
{
    private const int MAX_MANIFEST_BYTES = 5 * 1024 * 1024;

    public function __invoke(Request $request, Relay $relay, AddressGuard $guard, Channel $channel, string $signature, string $encoded): Response
    {
        $url = $relay->open($channel, $signature, $encoded);
        abort_if($url === null, 403);
        set_time_limit(0);

        try {
            $upstream = (new Upstream($guard))->open($url, [
                // VLC sends a channel's headers with every request it makes for
                // that channel, not just the first, and some servers check.
                'User-Agent' => $channel->user_agent ?? $request->userAgent(),
                'Referer' => $channel->referrer,
                'Range' => $request->header('Range'),
                'Accept' => '*/*',
            ]);
        } catch (StreamException $e) {
            return response($e->getMessage(), 502, ['Content-Type' => 'text/plain']);
        }

        if ($upstream->status >= 400) {
            $upstream->close();

            return response("The channel's server answered with error {$upstream->status}.", $upstream->status, ['Content-Type' => 'text/plain']);
        }

        $start = $upstream->peek(10);

        if (str_starts_with(preg_replace('/^\xEF\xBB\xBF/', '', $start) ?? '', '#EXTM3U')) {
            try {
                $body = $upstream->readAll(self::MAX_MANIFEST_BYTES);
            } catch (StreamException $e) {
                return response($e->getMessage(), 502, ['Content-Type' => 'text/plain']);
            }

            return response($relay->rewrite($channel, $body, $upstream->url), 200, [
                'Content-Type' => 'application/vnd.apple.mpegurl',
                'Cache-Control' => 'no-store',
            ]);
        }

        // This runs on the app's own origin, so a "channel" that is really a web
        // page must never be delivered as one.
        $type = strtolower($upstream->headers['content-type'] ?? '');
        $safe = preg_match('#^(video|audio)/|^application/(mp4|octet-stream)|^text/vtt#', $type);
        $headers = array_filter([
            'Content-Type' => $safe ? $type : 'application/octet-stream',
            'Content-Length' => $upstream->headers['content-length'] ?? null,
            'Content-Range' => $upstream->headers['content-range'] ?? null,
            'Accept-Ranges' => $upstream->headers['accept-ranges'] ?? null,
        ], fn (?string $value) => $value !== null);

        return response()->stream(function () use ($upstream): void {
            while (($chunk = $upstream->read()) !== null) {
                echo $chunk;

                if (ob_get_level() > 0) {
                    ob_flush();
                }

                flush();

                if (connection_aborted()) {
                    break;
                }
            }

            $upstream->close();
        }, $upstream->status, [
            ...$headers,
            'Cache-Control' => 'no-store',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }
}
