<?php

use App\Models\Theme;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;

uses(RefreshDatabase::class);

$colours = ['background' => '#101820', 'highlight' => '#F2AA4C', 'text' => '#ffffff', 'playing' => '#7ad7f0'];

it('saves a theme and offers it to every device', function () use ($colours): void {
    $this->post('/themes', ['name' => 'Evening', 'colours' => $colours])->assertRedirect('/');

    $this->get('/')->assertInertia(fn (Assert $page) => $page
        ->has('themes', 1)
        ->where('themes.0.name', 'Evening')
        ->where('themes.0.colours', $colours));
});

it('changes and removes a theme', function () use ($colours): void {
    $theme = Theme::factory()->create();

    $this->put("/themes/{$theme->id}", ['name' => 'Evening', 'colours' => $colours])->assertRedirect('/');
    expect($theme->refresh())->name->toBe('Evening')->colours->toBe($colours);

    $this->delete("/themes/{$theme->id}")->assertRedirect('/');
    $this->assertModelMissing($theme);
});

it('needs a name', function () use ($colours): void {
    $this->post('/themes', ['name' => '', 'colours' => $colours])
        ->assertSessionHasErrors(['name' => 'Give the theme a name.']);

    $this->assertDatabaseEmpty('themes');
});

it('accepts nothing but plain colours', function (mixed $value) use ($colours): void {
    $this->post('/themes', ['name' => 'Evening', 'colours' => [...$colours, 'text' => $value]])
        ->assertSessionHasErrors('colours.text');

    $this->assertDatabaseEmpty('themes');
})->with([
    'missing' => null,
    'a name' => 'red',
    'extra styles' => '#ffffff;background:url(https://tracker.example)',
    'a list' => [['#ffffff']],
]);

it('refuses parts a theme does not have', function () use ($colours): void {
    $this->post('/themes', ['name' => 'Evening', 'colours' => [...$colours, 'border' => '#ffffff']])
        ->assertSessionHasErrors('colours');
});

it('stops at fifty themes', function () use ($colours): void {
    Theme::factory()->count(50)->create();

    $this->post('/themes', ['name' => 'One more', 'colours' => $colours])
        ->assertSessionHasErrors(['name' => 'You have 50 themes. Remove one to make room.']);
});
