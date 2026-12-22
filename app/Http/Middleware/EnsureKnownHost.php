<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * NowStream has no login, so it only answers to names that belong to this
 * machine. That stops a website from pointing its own domain at 127.0.0.1 and
 * reading the app through the visitor's browser (DNS rebinding).
 */
class EnsureKnownHost
{
    public function handle(Request $request, Closure $next): Response
    {
        $host = strtolower(trim($request->getHost(), '[]'));

        $known = ! str_contains($host, '.')
            || filter_var($host, FILTER_VALIDATE_IP) !== false
            || str_ends_with($host, '.local')
            || in_array($host, array_map('strtolower', config('nowstream.allowed_hosts')), true);

        abort_unless($known, 403, 'This address is not allowed. Add it to NOWSTREAM_ALLOWED_HOSTS.');

        return $next($request);
    }
}
