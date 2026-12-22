<?php

use App\Http\Controllers\EvoLayerAttachmentController;
use App\Http\Controllers\Tv\GuideController;
use App\Http\Controllers\Tv\PlayerController;
use App\Http\Controllers\Tv\PlaylistController;
use App\Http\Controllers\Tv\ServerController;
use App\Http\Controllers\Tv\ThemeController;
use Illuminate\Support\Facades\Route;
use Inertia\Inertia;

// The TV app. It keeps the starter's `welcome` name because the shared layouts
// link to it.
Route::get('/', PlayerController::class)->name('welcome');

Route::post('playlists', [PlaylistController::class, 'store'])->name('playlists.store');
Route::post('playlists/{playlist}/refresh', [PlaylistController::class, 'refresh'])->name('playlists.refresh');
Route::delete('playlists/{playlist}', [PlaylistController::class, 'destroy'])->name('playlists.destroy');
Route::post('server', [ServerController::class, 'update'])->name('server.update');
Route::post('themes', [ThemeController::class, 'store'])->name('themes.store');
Route::put('themes/{theme}', [ThemeController::class, 'update'])->name('themes.update');
Route::delete('themes/{theme}', [ThemeController::class, 'destroy'])->name('themes.destroy');
Route::post('channels/{channel}/favourite', [GuideController::class, 'favourite'])->name('channels.favourite');
Route::post('channels/{channel}/report', [GuideController::class, 'report'])->name('channels.report');

Route::middleware(['auth', 'verified'])->group(function () {
    // Greeting hour is computed server-side and passed as a prop so the SSR
    // render and client hydration agree (no Date()-in-render mismatch).
    Route::get('home', fn () => Inertia::render('home', [
        'greetingHour' => now()->hour,
    ]))->defaults('component', 'home')->name('home');

    Route::inertia('dashboard', 'dashboard')->name('dashboard');

    Route::get('evolayer/contact-attachments/{media}', EvoLayerAttachmentController::class)
        ->middleware('evolayer.admin')
        ->name('evolayer.starter.contact-attachments.show');
});

require __DIR__.'/settings.php';
