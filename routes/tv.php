<?php

use App\Http\Controllers\Tv\GuideController;
use App\Http\Controllers\Tv\RelayController;
use App\Http\Controllers\Tv\ServerController;
use Illuminate\Support\Facades\Route;

// Read-only and called constantly during playback, so these skip the session
// and cookie work of the "web" group. Anything that changes data is in web.php.
Route::get('guide', [GuideController::class, 'index'])->name('guide.index');
Route::get('guide/channels', [GuideController::class, 'channels'])->name('guide.channels');
Route::get('guide/numbers/{number}', [GuideController::class, 'number'])->where('number', '[0-9]{1,9}')->name('guide.number');
Route::get('guide/channels/{channel}/play', [GuideController::class, 'play'])->whereNumber('channel')->name('guide.play');
Route::get('server', [ServerController::class, 'show'])->name('server.show');
Route::get('relay/{channel}/{signature}/{encoded}', RelayController::class)->whereNumber('channel')->name('relay');
