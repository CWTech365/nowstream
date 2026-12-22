<?php

use App\Support\Iptv\M3uParser;

/** @return list<array<string, mixed>> */
function parsePlaylist(string $playlist): array
{
    return iterator_to_array((new M3uParser)->parse(explode("\n", $playlist)), false);
}

it('reads a channel with its attributes and VLC header options', function (): void {
    $channels = parsePlaylist(<<<'M3U'
        #EXTM3U
        #EXTINF:-1 tvg-id="BBCNews.uk@HD" tvg-logo="https://example.com/a,b.png" group-title="News;World",BBC News, UK (1080p) [Geo-blocked] [Not 24/7]
        #EXTVLCOPT:http-user-agent=Mozilla/5.0
        #EXTVLCOPT:http-referrer=https://example.com/
        https://example.com/live.m3u8
        M3U);

    expect($channels)->toBe([[
        'name' => 'BBC News, UK',
        'tvg_id' => 'BBCNews.uk@HD',
        'logo' => 'https://example.com/a,b.png',
        'groups' => ';News;World;',
        'country' => 'uk',
        'quality' => '1080p',
        'geo_blocked' => true,
        'part_time' => true,
        'user_agent' => 'Mozilla/5.0',
        'referrer' => 'https://example.com/',
        'url' => 'https://example.com/live.m3u8',
        'kind' => 'hls',
    ]]);
});

it('copes with a byte order mark, Windows line endings and missing details', function (): void {
    $channels = parsePlaylist("\xEF\xBB\xBF#EXTM3U\r\n\r\n#EXTINF:-1,\r\nhttp://example.com/x\r\n");

    expect($channels)->toHaveCount(1)
        ->and($channels[0])->toMatchArray(['name' => 'Unnamed channel', 'groups' => ';Undefined;', 'logo' => null, 'country' => null]);
});

it('skips addresses a browser cannot open and never reuses their details', function (): void {
    $channels = parsePlaylist("#EXTINF:-1,Radio\nrtmp://example.com/live\nhttp://example.com/orphan\n#EXTINF:-1,Good\nhttp://example.com/good");

    expect(array_column($channels, 'name'))->toBe(['Good']);
});

it('does not accept a logo that is not a web address', function (): void {
    expect(parsePlaylist("#EXTINF:-1 tvg-logo=\"javascript:alert(1)\",A\nhttp://example.com/a")[0]['logo'])->toBeNull();
});

it('chooses the player from the address', function (string $url, string $kind): void {
    expect(M3uParser::kind($url))->toBe($kind);
})->with([
    ['https://example.com/live.m3u8?token=1', 'hls'],
    ['https://example.com/stream', 'hls'],
    ['https://example.com/manifest.mpd', 'dash'],
    ['https://example.com/live.ts', 'mpegts'],
    ['https://example.com/live.flv', 'flv'],
    ['https://example.com/film.MP4', 'file'],
]);
