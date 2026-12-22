<?php

use App\Models\Channel;
use App\Models\Playlist;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;

uses(RefreshDatabase::class);

it('asks for a playlist first, then opens on the last channel watched', function (): void {
    $this->get('/')->assertOk()->assertInertia(fn (Assert $page) => $page
        ->component('player')->where('playlists', [])->where('lastChannel', null));

    Channel::factory()->create(['watched_at' => now()->subHour()]);
    $latest = Channel::factory()->create(['watched_at' => now()]);

    $this->get('/')->assertInertia(fn (Assert $page) => $page->where('lastChannel.id', $latest->id));
});

it('does not reveal the login inside a playlist link', function (): void {
    Playlist::factory()->create(['url' => 'https://tv.example/get.php?username=sam&password=hunter2']);

    $this->get('/')->assertSee('tv.example')->assertDontSee('hunter2');
});

it('counts categories and countries', function (): void {
    Channel::factory()->create(['groups' => ';News;Sports;', 'country' => 'uk']);
    Channel::factory()->create(['groups' => ';News;', 'country' => null]);

    $this->getJson('/guide')->assertOk()->assertExactJson([
        'total' => 2,
        'categories' => [['name' => 'News', 'total' => 2], ['name' => 'Sports', 'total' => 1]],
        'countries' => [['code' => 'uk', 'total' => 1]],
    ]);
});

it('filters channels', function (array $filter, array $names): void {
    $playlist = Playlist::factory()->create();
    Channel::factory()->for($playlist)->create(['name' => 'Alpha', 'position' => 1, 'groups' => ';News;', 'country' => 'uk', 'favourite' => true]);
    Channel::factory()->for($playlist)->create(['name' => '100% Hits', 'position' => 2, 'groups' => ';Newsreel;', 'country' => 'fr', 'watched_at' => now()]);
    Channel::factory()->for($playlist)->create(['name' => 'Gone', 'position' => 3, 'groups' => ';Music;', 'failed_at' => now()]);

    $response = $this->getJson('/guide/channels?'.http_build_query($filter))->assertOk();

    expect($response->json('channels.*.name'))->toBe($names);
})->with([
    'everything' => [[], ['Alpha', '100% Hits', 'Gone']],
    'search ignores case' => [['q' => 'ALPH'], ['Alpha']],
    'search treats % as a character' => [['q' => '%'], ['100% Hits']],
    'category is exact' => [['category' => 'News'], ['Alpha']],
    'country' => [['country' => 'fr'], ['100% Hits']],
    'favourites' => [['list' => 'favourites'], ['Alpha']],
    'recently watched' => [['list' => 'recent'], ['100% Hits']],
    'hide off air' => [['working' => 1], ['Alpha', '100% Hits']],
]);

it('pages through long lists', function (): void {
    Channel::factory()->count(101)->for(Playlist::factory())->create();

    $this->getJson('/guide/channels')->assertJsonCount(100, 'channels')->assertJsonPath('nextPage', 2);
    $this->getJson('/guide/channels?page=2')->assertJsonCount(1, 'channels')->assertJsonPath('nextPage', null);
});

it('tunes by number', function (): void {
    $channel = Channel::factory()->create(['number' => 501]);

    $this->getJson('/guide/numbers/501')->assertOk()->assertJsonPath('id', $channel->id);
    $this->getJson('/guide/numbers/502')->assertNotFound();
});

it('offers the routes that can work for each channel', function (array $channel, bool $direct, bool $relay): void {
    $response = $this->getJson('/guide/channels/'.Channel::factory()->create($channel)->id.'/play')->assertOk();

    expect($response->json('direct') !== null)->toBe($direct)
        ->and($response->json('relay') !== null)->toBe($relay);
})->with([
    'plain' => [[], true, true],
    'needs headers a browser cannot send' => [['referrer' => 'https://tv.example/'], false, true],
    'only worked through the relay before' => [['needs_relay' => true], false, true],
    'DASH' => [['kind' => 'dash'], true, false],
]);

it('remembers what worked', function (): void {
    $channel = Channel::factory()->create();

    $this->post("/channels/{$channel->id}/report", ['ok' => false, 'relayed' => false])->assertNoContent();
    expect($channel->refresh()->failed_at)->not->toBeNull();

    $this->post("/channels/{$channel->id}/report", ['ok' => true, 'relayed' => true])->assertNoContent();
    expect($channel->refresh())->failed_at->toBeNull()->watched_at->not->toBeNull()->needs_relay->toBeTrue();
});

it('saves favourites and removes a playlist with its channels', function (): void {
    $channel = Channel::factory()->create();

    $this->post("/channels/{$channel->id}/favourite", ['on' => true])->assertNoContent();
    expect($channel->refresh()->favourite)->toBeTrue();

    $this->delete("/playlists/{$channel->playlist_id}")->assertRedirect('/');
    expect(Channel::query()->count())->toBe(0);
});

it('only answers to names that belong to this machine', function (string $host, int $status): void {
    config(['nowstream.allowed_hosts' => ['tv.example.com']]);

    $this->get("http://{$host}/guide")->assertStatus($status);
})->with([
    ['127.0.0.1:1560', 200],
    ['localhost', 200],
    ['192.168.1.20:1560', 200],
    ['living-room.local', 200],
    ['tv.example.com', 200],
    ['attacker.example', 403],
]);
