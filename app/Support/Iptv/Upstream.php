<?php

namespace App\Support\Iptv;

use CurlHandle;
use CurlMultiHandle;

/**
 * A pull-based HTTP download. Status and headers are known as soon as open()
 * returns, while the body is read in pieces, so live video is passed on as it
 * arrives instead of being held in memory.
 */
class Upstream
{
    private const int MAX_REDIRECTS = 6;

    private ?CurlHandle $curl = null;

    private ?CurlMultiHandle $multi = null;

    private string $buffer = '';

    private bool $finished = false;

    public int $status = 0;

    /** @var array<string, string> */
    public array $headers = [];

    public string $url = '';

    public function __construct(private readonly AddressGuard $guard) {}

    /** @param array<string, ?string> $headers */
    public function open(string $url, array $headers = []): static
    {
        for ($hop = 0; $hop <= self::MAX_REDIRECTS; $hop++) {
            // Every hop is checked: a public host may redirect to a private one.
            $this->connect($url, $headers);
            $location = $this->headers['location'] ?? null;

            if ($this->status < 300 || $this->status >= 400 || $location === null) {
                return $this;
            }

            $url = Url::resolve($url, $location);
            $this->close();
        }

        throw new StreamException('The server redirected too many times.');
    }

    /** The next piece of the body, or null at the end. */
    public function read(): ?string
    {
        while ($this->buffer === '' && ! $this->finished) {
            $this->pump();
        }

        if ($this->buffer === '') {
            return null;
        }

        $chunk = $this->buffer;
        $this->buffer = '';

        return $chunk;
    }

    /** Looks at the start of the body without consuming it. */
    public function peek(int $bytes): string
    {
        while (strlen($this->buffer) < $bytes && ! $this->finished) {
            $this->pump();
        }

        return substr($this->buffer, 0, $bytes);
    }

    public function readAll(int $limit): string
    {
        $body = '';

        while (($chunk = $this->read()) !== null) {
            $body .= $chunk;

            if (strlen($body) > $limit) {
                $this->close();

                throw new StreamException('The response was larger than expected.');
            }
        }

        return $body;
    }

    public function close(): void
    {
        if ($this->multi !== null && $this->curl !== null) {
            curl_multi_remove_handle($this->multi, $this->curl);
        }

        $this->curl = null;
        $this->multi = null;
        $this->finished = true;
    }

    /** @param array<string, ?string> $headers */
    private function connect(string $url, array $headers): void
    {
        $target = $this->guard->resolve($url);
        $this->url = $url;
        $this->status = 0;
        $this->headers = [];
        $this->buffer = '';
        $this->finished = false;
        $ip = str_contains($target['ip'], ':') ? "[{$target['ip']}]" : $target['ip'];
        $lines = [];

        foreach (array_filter($headers, fn (?string $value) => $value !== null && $value !== '') as $name => $value) {
            $lines[] = $name.': '.str_replace(["\r", "\n"], '', $value);
        }

        $this->curl = curl_init();
        curl_setopt_array($this->curl, [
            CURLOPT_URL => $url,
            CURLOPT_PROTOCOLS_STR => 'http,https',
            // Connect to the address that was checked, not a fresh lookup.
            CURLOPT_RESOLVE => ["{$target['host']}:{$target['port']}:{$ip}"],
            CURLOPT_HTTPHEADER => $lines,
            CURLOPT_FOLLOWLOCATION => false,
            CURLOPT_CONNECTTIMEOUT => 8,
            CURLOPT_LOW_SPEED_LIMIT => 1,
            CURLOPT_LOW_SPEED_TIME => 15,
            CURLOPT_HEADERFUNCTION => function (CurlHandle $curl, string $line): int {
                if (preg_match('#^HTTP/\S+\s+(\d{3})#', $line, $m)) {
                    $this->status = (int) $m[1];
                    $this->headers = [];
                } elseif (str_contains($line, ':')) {
                    [$name, $value] = explode(':', $line, 2);
                    $this->headers[strtolower(trim($name))] = trim($value);
                }

                return strlen($line);
            },
            CURLOPT_WRITEFUNCTION => function (CurlHandle $curl, string $data): int {
                $this->buffer .= $data;

                return strlen($data);
            },
        ]);

        $this->multi = curl_multi_init();
        curl_multi_add_handle($this->multi, $this->curl);

        while ($this->buffer === '' && ! $this->finished) {
            $this->pump();
        }

        if ($this->status === 0) {
            $this->close();

            throw new StreamException("Could not connect to {$target['host']}.");
        }
    }

    private function pump(): void
    {
        if ($this->multi === null) {
            $this->finished = true;

            return;
        }

        curl_multi_exec($this->multi, $running);

        if (! $running) {
            $this->finished = true;
        } elseif ($this->buffer === '') {
            curl_multi_select($this->multi, 1.0);
        }
    }
}
