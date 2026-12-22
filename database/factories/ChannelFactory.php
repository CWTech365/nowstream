<?php

namespace Database\Factories;

use App\Models\Channel;
use App\Models\Playlist;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/** @extends Factory<Channel> */
class ChannelFactory extends Factory
{
    /** @return array<string, mixed> */
    public function definition(): array
    {
        $number = fake()->unique()->numberBetween(1000, 999_999);

        return [
            'playlist_id' => Playlist::factory(),
            'key' => sha1(Str::random()),
            'import_token' => 'factory',
            'position' => $number,
            'number' => $number,
            'name' => fake()->words(2, true),
            'groups' => ';News;',
            'url' => 'https://example.com/live.m3u8',
            'kind' => 'hls',
        ];
    }
}
