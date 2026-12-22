<?php

namespace App\Http\Controllers\Tv;

use App\Http\Controllers\Controller;
use App\Support\Network;
use App\Support\ServerControl;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Validation\Rule;

class ServerController extends Controller
{
    /** Asked again and again while the server restarts, to see when it is back. */
    public function show(): JsonResponse
    {
        return response()->json(['shared' => Network::isShared()]);
    }

    public function update(Request $request): Response
    {
        abort_unless(ServerControl::allows($request), 403);

        $data = $request->validate(['action' => ['required', Rule::in(ServerControl::ACTIONS)]]);
        ServerControl::ask($data['action']);

        return response()->noContent();
    }
}
