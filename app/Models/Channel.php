<?php

namespace App\Models;

use Database\Factories\ChannelFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * @property int $id
 * @property string $name
 * @property string $url
 * @property string $kind
 * @property ?string $user_agent
 * @property ?string $referrer
 */
class Channel extends Model
{
    /** @use HasFactory<ChannelFactory> */
    use HasFactory;

    /** @return BelongsTo<Playlist, $this> */
    public function playlist(): BelongsTo
    {
        return $this->belongsTo(Playlist::class);
    }

    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'favourite' => 'boolean',
            'geo_blocked' => 'boolean',
            'part_time' => 'boolean',
            'needs_relay' => 'boolean',
            'failed_at' => 'datetime',
            'watched_at' => 'datetime',
        ];
    }

    /** Browsers cannot set these headers themselves, so the server must. */
    public function requiresHeaders(): bool
    {
        return $this->user_agent !== null || $this->referrer !== null;
    }

    /** @return array<string, mixed> */
    public function toGuide(): array
    {
        return [
            'id' => $this->id,
            'number' => $this->number,
            'name' => $this->name,
            'logo' => $this->logo,
            'fallbackLogo' => $this->fallback_logo,
            'groups' => array_values(array_filter(explode(';', $this->groups))),
            'country' => $this->country,
            'quality' => $this->quality,
            'geoBlocked' => $this->geo_blocked,
            'partTime' => $this->part_time,
            'favourite' => $this->favourite,
            'failed' => $this->failed_at !== null,
        ];
    }
}
