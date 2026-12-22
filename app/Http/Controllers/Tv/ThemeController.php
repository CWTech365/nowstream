<?php

namespace App\Http\Controllers\Tv;

use App\Http\Controllers\Controller;
use App\Models\Theme;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

class ThemeController extends Controller
{
    private const MOST = 50;

    public function store(Request $request): RedirectResponse
    {
        $data = $this->validated($request);

        if (Theme::query()->count() >= self::MOST) {
            throw ValidationException::withMessages([
                'name' => 'You have '.self::MOST.' themes. Remove one to make room.',
            ]);
        }

        Theme::query()->create($data);

        return to_route('welcome');
    }

    public function update(Request $request, Theme $theme): RedirectResponse
    {
        $theme->update($this->validated($request));

        return to_route('welcome');
    }

    public function destroy(Theme $theme): RedirectResponse
    {
        $theme->delete();

        return to_route('welcome');
    }

    /** @return array{name: string, colours: array<string, string>} */
    private function validated(Request $request): array
    {
        $rules = ['name' => ['required', 'string', 'max:40'], 'colours' => ['required', 'array:'.implode(',', Theme::PARTS)]];

        foreach (Theme::PARTS as $part) {
            // These end up in the page's styles, so nothing but a colour gets in.
            $rules["colours.{$part}"] = ['required', 'string', 'regex:/\A#[0-9a-f]{6}\z/i'];
        }

        return $request->validate($rules, [
            'name.required' => 'Give the theme a name.',
            'colours.*.regex' => 'Use a colour such as #f4b335.',
        ]);
    }
}
