<?php

namespace App\Http\Controllers\Tv;

use App\Http\Controllers\Controller;
use App\Models\Channel;
use App\Models\Playlist;
use App\Models\Theme;
use App\Support\Network;
use App\Support\ServerControl;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class PlayerController extends Controller
{
    public function __invoke(Request $request): Response
    {
        return Inertia::render('player', [
            'playlists' => Playlist::query()->withCount('channels')->orderBy('id')->get()
                ->map(fn (Playlist $playlist) => [
                    'id' => $playlist->id,
                    'name' => $playlist->name,
                    // Links from paid providers carry a login, so only the host is shown.
                    'host' => parse_url($playlist->url, PHP_URL_HOST),
                    'channels' => $playlist->channels_count,
                    'error' => $playlist->last_error,
                    'importedAt' => $playlist->imported_at?->toIso8601String(),
                ]),
            'lastChannel' => Channel::query()->whereNotNull('watched_at')->latest('watched_at')->first()?->toGuide(),
            'themes' => Theme::query()->orderBy('id')->get(['id', 'name', 'colours']),
            'suggestedPlaylist' => config('nowstream.suggested_playlist'),
            'network' => Network::describe(),
            'canControl' => ServerControl::allows($request),
            'version' => config('nowstream.version'),
        ]);
    }
}
