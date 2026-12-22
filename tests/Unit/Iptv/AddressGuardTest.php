<?php

use App\Support\Iptv\AddressGuard;
use App\Support\Iptv\StreamException;

it('refuses addresses inside the home network', function (string $url): void {
    (new AddressGuard)->resolve($url);
})->with([
    'http://127.0.0.1/',
    'http://localhost:1560/',
    'http://192.168.1.1/admin',
    'http://10.0.0.5/',
    'http://169.254.169.254/latest/meta-data',
    'http://[::1]/',
    'http://[::ffff:127.0.0.1]/',
])->throws(StreamException::class, 'private network');

it('refuses other protocols', function (string $url): void {
    (new AddressGuard)->resolve($url);
})->with(['file:///etc/passwd', 'gopher://8.8.8.8/', 'not a url'])->throws(StreamException::class, 'Only http and https');

it('accepts a public address and works out the port', function (): void {
    expect((new AddressGuard)->resolve('https://8.8.8.8/x'))->toBe(['host' => '8.8.8.8', 'port' => 443, 'ip' => '8.8.8.8']);
});

it('can be told to allow the home network', function (): void {
    config(['nowstream.allow_private_streams' => true]);

    expect((new AddressGuard)->resolve('http://192.168.1.5:5004/auto/v1')['port'])->toBe(5004);
});
