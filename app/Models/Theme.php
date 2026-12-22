<?php

namespace App\Models;

use Database\Factories\ThemeFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

/**
 * Colours someone picked, kept on the server so every device can use them.
 *
 * @property int $id
 * @property string $name
 * @property array{background: string, highlight: string, text: string, playing: string} $colours
 */
class Theme extends Model
{
    /** @use HasFactory<ThemeFactory> */
    use HasFactory;

    public const PARTS = ['background', 'highlight', 'text', 'playing'];

    protected $guarded = [];

    protected function casts(): array
    {
        return ['colours' => 'array'];
    }
}
