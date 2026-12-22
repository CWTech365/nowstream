<?php

use App\Support\Network;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;

uses(RefreshDatabase::class);

beforeEach(function (): void {
    $this->note = tempnam(sys_get_temp_dir(), 'nowstream');
    unlink($this->note);
    config(['nowstream.control' => $this->note]);
});

afterEach(fn () => @unlink($this->note));

it('passes on what the computer it runs on asks for', function (string $action): void {
    $this->postJson('/server', ['action' => $action])->assertNoContent();

    expect(file_get_contents($this->note))->toBe($action);
})->with(['quit', 'share', 'unshare']);

it('does not let other devices turn it off', function (array $server): void {
    $this->withServerVariables($server)->postJson('/server', ['action' => 'quit'])->assertForbidden();

    expect(file_exists($this->note))->toBeFalse();
    $this->withServerVariables($server)->get('/')
        ->assertInertia(fn (Assert $page) => $page->where('canControl', false));
})->with([
    'a phone' => [['REMOTE_ADDR' => '192.168.1.30']],
    'someone behind a proxy on this computer' => [['REMOTE_ADDR' => '127.0.0.1', 'HTTP_X_FORWARDED_FOR' => '203.0.113.9']],
    'a phone claiming to be this computer' => [['REMOTE_ADDR' => '192.168.1.30', 'HTTP_X_FORWARDED_FOR' => '127.0.0.1']],
]);

it('offers no controls when nothing is there to act on them', function (): void {
    config(['nowstream.control' => null]);

    $this->get('/')->assertInertia(fn (Assert $page) => $page->where('canControl', false));
    $this->postJson('/server', ['action' => 'quit'])->assertForbidden();
});

it('refuses anything else', function (): void {
    $this->postJson('/server', ['action' => 'format c:'])->assertJsonValidationErrorFor('action');

    expect(file_exists($this->note))->toBeFalse();
});

it('gives an address and a code to scan only while sharing', function (): void {
    config(['nowstream.bind' => '127.0.0.1']);
    $this->getJson('/server')->assertExactJson(['shared' => false]);
    expect(Network::describe())->toBe(['shared' => false, 'addresses' => [], 'qr' => null]);

    config(['nowstream.bind' => '0.0.0.0']);
    $this->getJson('/server')->assertExactJson(['shared' => true]);
});

it('puts the likeliest address first', function (?string $launcher, ?string $outgoing, array $all, array $expected): void {
    expect(Network::order($launcher, $outgoing, $all))->toBe($expected);
})->with([
    'the one with a router' => ['192.168.1.20', '10.8.0.2', ['172.17.0.1', '192.168.1.20'], ['192.168.1.20', '10.8.0.2', '172.17.0.1']],
    'not one from an earlier network' => ['192.168.1.20', '10.0.0.7', ['10.0.0.7'], ['10.0.0.7']],
    'only what the launcher found' => ['192.168.1.20', null, [], ['192.168.1.20']],
    'none that other devices cannot reach' => [null, '127.0.0.1', ['127.0.1.1', '169.254.3.4'], []],
]);
