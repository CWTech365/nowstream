<?php

use App\Support\Iptv\LogoFinder;
use Illuminate\Support\Facades\Cache;

beforeEach(function (): void {
    config(['nowstream.find_logos' => true]);
    Cache::put('logo-index', [
        'channels' => ['One.uk' => 'https://example.com/one.png'],
        'files' => ['food-and-drink-uk' => 'countries/united-kingdom/food-and-drink-uk.png'],
    ]);
});

it('replaces logos that are missing or on Imgur', function (array $entry, ?string $logo): void {
    expect(app(LogoFinder::class)->find([
        'name' => 'x', 'tvg_id' => null, 'country' => null, 'logo' => null, ...$entry,
    ]))->toBe($logo);
})->with([
    'by channel id' => [['tvg_id' => 'One.uk@HD', 'logo' => 'https://i.imgur.com/a.png'], 'https://example.com/one.png'],
    'by name and country' => [['name' => 'Food & Drink HD', 'country' => 'uk'], 'https://raw.githubusercontent.com/tv-logo/tv-logos/main/countries/united-kingdom/food-and-drink-uk.png'],
    'same name, other country' => [['name' => 'Food & Drink', 'country' => 'us'], null],
    'already has a working logo' => [['tvg_id' => 'One.uk', 'logo' => 'https://example.org/own.png'], null],
]);
