<?php

namespace App\Support;

/** Which addresses other devices can use to reach this server. */
class Network
{
    /** @return array{shared: bool, addresses: list<string>} */
    public static function describe(): array
    {
        $shared = ! in_array(config('nowstream.bind'), ['127.0.0.1', '::1', 'localhost'], true);
        $addresses = $shared ? (gethostbynamel((string) gethostname()) ?: []) : [];

        return [
            'shared' => $shared,
            'addresses' => array_values(array_map(
                fn (string $ip) => "http://{$ip}:".config('nowstream.port'),
                array_filter($addresses, fn (string $ip) => ! str_starts_with($ip, '127.')),
            )),
        ];
    }
}
