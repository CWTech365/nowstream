<?php

namespace App\Support;

use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\IpUtils;

/**
 * Lets the page turn NowStream off or share it. The page cannot do either by
 * itself, so it leaves a note in a file that the launcher looks for.
 */
class ServerControl
{
    public const ACTIONS = ['quit', 'share', 'unshare'];

    /**
     * There is no login, so only the computer NowStream runs on may do this. A
     * request passed on by a proxy also comes from this computer, but says so.
     */
    public static function allows(Request $request): bool
    {
        return config('nowstream.control') !== null
            && IpUtils::checkIp((string) $request->server('REMOTE_ADDR'), ['127.0.0.0/8', '::1'])
            && ! $request->headers->has('X-Forwarded-For')
            && ! $request->headers->has('Forwarded')
            && ! $request->headers->has('Via');
    }

    public static function ask(string $action): void
    {
        $file = config('nowstream.control');

        // Renamed into place, so the launcher never reads half of it.
        file_put_contents("{$file}.new", $action);
        rename("{$file}.new", $file);
    }
}
