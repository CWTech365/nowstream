import { router } from '@inertiajs/react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { askServer, serverSharing } from '@/lib/tv-api';
import type { Network } from '@/lib/tv-api';

export function OtherDevices({
    network,
    canControl,
}: {
    network: Network;
    canControl: boolean;
}) {
    const [state, setState] = useState<'ready' | 'busy' | 'failed'>('ready');
    const [address, ...others] = network.addresses;

    const change = async () => {
        const share = !network.shared;
        setState('busy');

        if (
            (await askServer(share ? 'share' : 'unshare')) &&
            (await serverSharing(share))
        ) {
            router.reload({ onFinish: () => setState('ready') });
        } else {
            setState('failed');
        }
    };

    return (
        <section className="space-y-3 text-sm">
            <h3 className="font-semibold">
                Watch on a phone, tablet or another TV
            </h3>

            {network.shared && address && (
                <>
                    <div className="flex flex-col gap-4 sm:flex-row">
                        {network.qr && (
                            <svg
                                role="img"
                                aria-label={`Code to scan for ${address}`}
                                // Phones need the white edge to find the code.
                                viewBox={`-4 -4 ${network.qr.size + 8} ${network.qr.size + 8}`}
                                shapeRendering="crispEdges"
                                className="size-40 shrink-0 self-center rounded-md bg-white fill-black"
                            >
                                <path d={network.qr.path} />
                            </svg>
                        )}
                        <ol className="list-decimal space-y-2 pl-4">
                            <li>Connect the device to the same Wi-Fi.</li>
                            <li>
                                Point its camera at this code, or type this into
                                its web browser:
                                <span className="mt-1 block font-mono text-base font-semibold break-all select-all">
                                    {address}
                                </span>
                            </li>
                            <li>
                                To keep it as an app on iPhone or iPad, press
                                Share in Safari, then Add to Home Screen.
                            </li>
                        </ol>
                    </div>
                    {others.length > 0 && (
                        <p className="text-muted-foreground">
                            If that does not open, try {others.join(' or ')}
                        </p>
                    )}
                    <p className="text-muted-foreground">
                        The computer running NowStream has to stay on. Anyone on
                        your network can use NowStream while sharing is on.
                    </p>
                </>
            )}

            {network.shared && !address && (
                <p className="text-muted-foreground">
                    This computer is not connected to a network.
                </p>
            )}

            {!network.shared && (
                <p className="text-muted-foreground">
                    {canControl
                        ? 'Only this computer can use NowStream right now. If your computer asks about the firewall, choose Allow for private networks.'
                        : 'Only the computer NowStream runs on can use it right now.'}
                </p>
            )}

            {canControl && (
                <Button
                    variant={network.shared ? 'secondary' : 'default'}
                    disabled={state === 'busy'}
                    onClick={() => void change()}
                >
                    {state === 'busy' && <Spinner />}
                    {state === 'busy'
                        ? 'NowStream is restarting'
                        : network.shared
                          ? 'Stop sharing'
                          : 'Share with my other devices'}
                </Button>
            )}
            {state === 'failed' && (
                <p role="alert" className="text-destructive-foreground">
                    That did not work. Try again, or restart NowStream.
                </p>
            )}
        </section>
    );
}
