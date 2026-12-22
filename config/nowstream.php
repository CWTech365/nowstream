<?php

return [

    'version' => env('NOWSTREAM_VERSION', 'dev'),

    // Where the server listens. Set by the launcher; used to show the address
    // other devices can open.
    'bind' => env('NOWSTREAM_BIND', '127.0.0.1'),
    'port' => (int) env('NOWSTREAM_PORT', 1560),
    'address' => env('NOWSTREAM_ADDRESS'),

    // The file the launcher watches for requests to share or turn off. Without
    // a launcher there is nobody to act on them, so the page does not offer it.
    'control' => env('NOWSTREAM_CONTROL'),

    // Offered on the first-run screen. Users can connect any other M3U link.
    'suggested_playlist' => env('NOWSTREAM_SUGGESTED_PLAYLIST', 'https://iptv-org.github.io/iptv/index.m3u'),

    // Playlists older than this are re-imported in the background on next use.
    'refresh_hours' => (int) env('NOWSTREAM_REFRESH_HOURS', 12),

    // Look up replacements for logos that are missing or hosted on Imgur.
    'find_logos' => (bool) env('NOWSTREAM_FIND_LOGOS', true),

    'max_playlist_bytes' => (int) env('NOWSTREAM_MAX_PLAYLIST_MB', 100) * 1024 * 1024,

    // Lets playlists and streams point at private addresses, for a TV tuner on
    // your own network. Off by default so a playlist cannot probe your LAN.
    'allow_private_streams' => (bool) env('NOWSTREAM_ALLOW_PRIVATE_STREAMS', false),

    // Extra hostnames this server answers to (comma-separated). IP addresses,
    // localhost, *.local and single-word machine names always work.
    'allowed_hosts' => array_filter(array_map('trim', explode(',', (string) env('NOWSTREAM_ALLOWED_HOSTS', '')))),

];
