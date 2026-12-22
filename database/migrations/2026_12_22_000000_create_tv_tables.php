<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('playlists', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->text('url');
            $table->string('last_error')->nullable();
            $table->timestamp('imported_at')->nullable();
            $table->timestamps();
        });

        Schema::create('channels', function (Blueprint $table) {
            $table->id();
            $table->foreignId('playlist_id')->constrained()->cascadeOnDelete();
            // Identity that survives a refresh, so favourites are kept when a
            // channel's stream URL changes.
            $table->char('key', 40);
            $table->string('import_token', 16);
            $table->unsignedInteger('position');
            // What the viewer types on the remote. Kept across refreshes.
            $table->unsignedInteger('number')->unique();
            $table->string('name');
            $table->string('tvg_id')->nullable();
            $table->text('logo')->nullable();
            $table->text('fallback_logo')->nullable();
            $table->string('groups')->default(';Undefined;');
            $table->char('country', 2)->nullable();
            $table->string('quality', 16)->nullable();
            $table->boolean('geo_blocked')->default(false);
            $table->boolean('part_time')->default(false);
            $table->text('url');
            $table->string('kind', 8);
            $table->text('user_agent')->nullable();
            $table->text('referrer')->nullable();
            $table->boolean('needs_relay')->default(false);
            $table->boolean('favourite')->default(false);
            $table->timestamp('failed_at')->nullable();
            $table->timestamp('watched_at')->nullable();
            $table->timestamps();

            $table->unique(['playlist_id', 'key']);
            $table->index(['playlist_id', 'position']);
            $table->index('country');
            $table->index('favourite');
            $table->index('watched_at');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('channels');
        Schema::dropIfExists('playlists');
    }
};
