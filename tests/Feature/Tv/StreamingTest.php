<?php

use App\Models\Channel;
use App\Models\Playlist;
use App\Support\Iptv\PlaylistImporter;
use App\Support\Iptv\Relay;
use App\Support\Iptv\StreamException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Symfony\Component\Process\Process;

uses(RefreshDatabase::class);

beforeEach(function (): void {
    // The fixture server runs on this machine, which is normally off limits.
    config(['nowstream.allow_private_streams' => true]);

    $this->server = new Process(['node', base_path('tests/Fixtures/iptv-server.mjs')]);
    $this->server->start();
    $this->server->waitUntil(fn (string $type, string $output) => str_contains($output, "\n"));
    $this->host = 'http://127.0.0.1:'.trim($this->server->getOutput());
});

afterEach(fn () => $this->server->stop(0));

function importFrom(string $url): Playlist
{
    $playlist = Playlist::query()->create(['name' => 'Test', 'url' => $url]);
    app(PlaylistImporter::class)->import($playlist);

    return $playlist;
}

it('connects a playlist and numbers its channels from 1', function (): void {
    $this->post('/playlists', ['url' => "{$this->host}/list.m3u"])->assertRedirect('/')->assertSessionHasNoErrors();

    expect(Channel::query()->orderBy('position')->get(['number', 'name', 'country', 'kind'])->toArray())->toBe([
        ['number' => 1, 'name' => 'One', 'country' => 'uk', 'kind' => 'hls'],
        ['number' => 2, 'name' => 'Two', 'country' => 'fr', 'kind' => 'mpegts'],
    ]);
});

it('keeps numbers and favourites when the playlist changes', function (): void {
    $playlist = importFrom("{$this->host}/list.m3u");
    Channel::query()->where('name', 'Two')->update(['favourite' => true]);

    $playlist->update(['url' => "{$this->host}/shorter.m3u"]);
    app(PlaylistImporter::class)->import($playlist);

    $two = Channel::query()->where('name', 'Two')->sole();
    expect(Channel::query()->orderBy('position')->pluck('number', 'name')->all())->toBe(['New' => 3, 'Two' => 2])
        ->and($two->favourite)->toBeTrue()
        ->and($two->url)->toEndWith('/moved.ts');
});

it('keeps the working guide when a refresh fails', function (): void {
    $playlist = importFrom("{$this->host}/list.m3u");
    $playlist->update(['url' => "{$this->host}/empty.m3u"]);

    expect(fn () => app(PlaylistImporter::class)->import($playlist))->toThrow(StreamException::class, 'No channels were found')
        ->and($playlist->channels()->count())->toBe(2)
        ->and($playlist->refresh()->last_error)->toContain('No channels were found');
});

it('explains a link that is not a playlist and does not keep it', function (string $path, string $message): void {
    $this->post('/playlists', ['url' => $this->host.$path])->assertSessionHasErrors(['url' => $message]);

    expect(Playlist::query()->count())->toBe(0);
})->with([
    ['/empty.m3u', 'No channels were found at that link. Is it an M3U playlist?'],
    ['/missing.m3u', 'The playlist server answered with error 404.'],
]);

it('accepts a link to a single stream', function (): void {
    importFrom("{$this->host}/live/master.m3u8");

    expect(Channel::query()->sole()->only('name', 'kind'))->toBe(['name' => 'Test', 'kind' => 'hls']);
});

it('relays a channel from master playlist to video, sending its headers each time', function (): void {
    $channel = Channel::factory()->create([
        'url' => "{$this->host}/moved", 'user_agent' => 'SetTopBox', 'referrer' => 'https://tv.example/',
    ]);

    $master = $this->get($this->getJson("/guide/channels/{$channel->id}/play")->json('relay'))->assertOk()->getContent();
    preg_match('#^/relay/\S+$#m', $master, $variant);
    $media = $this->get($variant[0])->assertOk()->assertHeader('Content-Type', 'application/vnd.apple.mpegurl')->getContent();
    preg_match('#^/relay/\S+$#m', $media, $segment);
    $video = $this->get($segment[0])->assertOk()->assertHeader('Content-Type', 'video/mp2t');

    expect($media)->toMatch('#METHOD=AES-128,URI="/relay/[^"]+"#')->not->toContain('127.0.0.1')
        ->and($video->streamedContent())->toBe('video for SetTopBox from https://tv.example/');
});

it('never serves a web page as a web page', function (): void {
    $channel = Channel::factory()->create(['url' => "{$this->host}/page"]);

    $this->get(app(Relay::class)->link($channel, $channel->url))
        ->assertHeader('Content-Type', 'application/octet-stream')
        ->assertHeader('X-Content-Type-Options', 'nosniff');
});

it('passes on the error of a dead channel', function (): void {
    $channel = Channel::factory()->create(['url' => "{$this->host}/dead.m3u8"]);

    $this->get(app(Relay::class)->link($channel, $channel->url))->assertNotFound();
});

it('refuses links it did not sign', function (): void {
    [$one, $two] = Channel::factory()->count(2)->create();
    $link = app(Relay::class)->link($one, "{$this->host}/live/master.m3u8");

    $this->get(str_replace("/relay/{$one->id}/", "/relay/{$two->id}/", $link))->assertForbidden();
    $this->get($link.'x')->assertForbidden();
});

it('does not reach into the home network', function (): void {
    config(['nowstream.allow_private_streams' => false]);
    $channel = Channel::factory()->create(['url' => "{$this->host}/live/master.m3u8"]);

    $this->get(app(Relay::class)->link($channel, $channel->url))->assertStatus(502)->assertSee('private network');
});
