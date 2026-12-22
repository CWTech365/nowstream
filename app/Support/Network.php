<?php

namespace App\Support;

use BaconQrCode\Common\ErrorCorrectionLevel;
use BaconQrCode\Encoder\Encoder;

/** Which addresses other devices can use to reach this server. */
class Network
{
    public static function isShared(): bool
    {
        return ! in_array(config('nowstream.bind'), ['127.0.0.1', '::1', 'localhost'], true);
    }

    /** @return array{shared: bool, addresses: list<string>, qr: array{size: int, path: string}|null} */
    public static function describe(): array
    {
        $addresses = self::isShared() ? array_map(
            fn (string $ip) => "http://{$ip}:".config('nowstream.port'),
            self::order(
                config('nowstream.address'),
                self::outgoing(),
                gethostbynamel((string) gethostname()) ?: [],
            ),
        ) : [];

        return [
            'shared' => self::isShared(),
            'addresses' => $addresses,
            'qr' => $addresses === [] ? null : self::qr($addresses[0]),
        ];
    }

    /**
     * The likeliest address first. The launcher looks for the network card with
     * a router behind it, but a laptop may have changed networks since then.
     *
     * @param  list<string>  $all
     * @return list<string>
     */
    public static function order(?string $launcher, ?string $outgoing, array $all): array
    {
        $known = array_filter([$outgoing, ...$all]);

        if ($launcher && ($known === [] || in_array($launcher, $known, true))) {
            array_unshift($known, $launcher);
        }

        return array_values(array_unique(array_filter(
            $known,
            fn (string $ip) => filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV4) !== false
                && ! str_starts_with($ip, '127.')
                && ! str_starts_with($ip, '169.254.'),
        )));
    }

    /** Picking a route sends nothing, but shows which address would be used. */
    private static function outgoing(): ?string
    {
        $socket = @stream_socket_client('udp://192.0.2.1:9', timeout: 1);

        if ($socket === false) {
            return null;
        }

        $name = (string) stream_socket_get_name($socket, false);
        fclose($socket);

        return strstr($name, ':', true) ?: null;
    }

    /** @return array{size: int, path: string} the dark squares, as an SVG path */
    private static function qr(string $address): array
    {
        $matrix = Encoder::encode($address, ErrorCorrectionLevel::M())->getMatrix();
        $path = '';

        for ($y = 0; $y < $matrix->getHeight(); $y++) {
            for ($x = 0; $x < $matrix->getWidth(); $x++) {
                if ($matrix->get($x, $y) === 1) {
                    $path .= "M{$x} {$y}h1v1h-1z";
                }
            }
        }

        return ['size' => $matrix->getWidth(), 'path' => $path];
    }
}
