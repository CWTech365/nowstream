<?php

namespace App\Support\Iptv;

/**
 * Resolves a host once and refuses private addresses, so a playlist entry
 * cannot be used to reach the router or other devices on the viewer's network.
 */
class AddressGuard
{
    /**
     * @return array{host: string, port: int, ip: string} The address to connect to.
     *                                                    Callers must pin the connection to it.
     */
    public function resolve(string $url): array
    {
        $parts = parse_url($url);
        $scheme = strtolower($parts['scheme'] ?? '');
        $host = trim($parts['host'] ?? '', '[]');

        if (! in_array($scheme, ['http', 'https'], true) || $host === '') {
            throw new StreamException('Only http and https addresses are supported.');
        }

        $ip = filter_var($host, FILTER_VALIDATE_IP) ? $host : $this->lookup($host);

        if ($ip === null) {
            throw new StreamException("Could not find the server {$host}.");
        }

        if (! config('nowstream.allow_private_streams') && ! $this->isPublic($ip)) {
            throw new StreamException('That address is on a private network, which is turned off.');
        }

        return ['host' => $host, 'port' => $parts['port'] ?? ($scheme === 'https' ? 443 : 80), 'ip' => $ip];
    }

    public function isPublic(string $ip): bool
    {
        // IPv4 hidden inside IPv6 (::ffff:127.0.0.1) must be judged as IPv4.
        $packed = (string) inet_pton($ip);

        if (strlen($packed) === 16 && str_starts_with($packed, str_repeat("\0", 10)."\xff\xff")) {
            $ip = (string) inet_ntop(substr($packed, 12));
        }

        return filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_GLOBAL_RANGE) !== false;
    }

    protected function lookup(string $host): ?string
    {
        $v4 = gethostbynamel($host);

        if ($v4 !== false && $v4 !== []) {
            return $v4[0];
        }

        $v6 = @dns_get_record($host, DNS_AAAA);

        return $v6 ? $v6[0]['ipv6'] : null;
    }
}
