<?php

namespace Database\Factories;

use App\Models\Theme;
use Illuminate\Database\Eloquent\Factories\Factory;

/** @extends Factory<Theme> */
class ThemeFactory extends Factory
{
    /** @return array<string, mixed> */
    public function definition(): array
    {
        return [
            'name' => fake()->words(2, true),
            'colours' => [
                'background' => '#101820',
                'highlight' => '#f2aa4c',
                'text' => '#ffffff',
                'playing' => '#7ad7f0',
            ],
        ];
    }
}
