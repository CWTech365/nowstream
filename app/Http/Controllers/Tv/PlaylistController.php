<?php

namespace App\Http\Controllers\Tv;

use App\Http\Controllers\Controller;
use App\Models\Playlist;
use App\Support\Iptv\PlaylistImporter;
use App\Support\Iptv\StreamException;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

class PlaylistController extends Controller
{
    public function store(Request $request, PlaylistImporter $importer): RedirectResponse
    {
        $data = $request->validate([
            'url' => ['required', 'string', 'max:2048', 'url:http,https'],
            'name' => ['nullable', 'string', 'max:80'],
        ]);

        $playlist = Playlist::query()->where('url', $data['url'])->first();
        $created = $playlist === null;
        $playlist ??= Playlist::query()->create([
            'url' => $data['url'],
            'name' => ($data['name'] ?? null) ?: parse_url($data['url'], PHP_URL_HOST),
        ]);

        try {
            $importer->import($playlist);
        } catch (StreamException $e) {
            if ($created) {
                $playlist->delete();
            }

            throw ValidationException::withMessages(['url' => $e->getMessage()]);
        }

        return to_route('welcome');
    }

    public function refresh(Playlist $playlist, PlaylistImporter $importer): RedirectResponse
    {
        try {
            $importer->import($playlist);
        } catch (StreamException $e) {
            throw ValidationException::withMessages(['playlist' => $e->getMessage()]);
        }

        return to_route('welcome');
    }

    public function destroy(Playlist $playlist): RedirectResponse
    {
        $playlist->delete();

        return to_route('welcome');
    }
}
