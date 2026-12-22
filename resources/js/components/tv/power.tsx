import { Power } from 'lucide-react';
import { useState } from 'react';
import { Brand } from '@/components/tv/brand';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Spinner } from '@/components/ui/spinner';
import type { Theme } from '@/hooks/use-theme';
import { askServer, serverIsOff } from '@/lib/tv-api';
import { cn } from '@/lib/utils';

/** Closing the page leaves NowStream running, so this is how to stop it. */
export function PowerDialog({
    open,
    onOpenChange,
    onOff,
    surface,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onOff: () => void;
    surface: Theme['surface'];
}) {
    const [state, setState] = useState<'asking' | 'stopping' | 'failed'>(
        'asking',
    );

    const turnOff = async () => {
        setState('stopping');

        if ((await askServer('quit')) && (await serverIsOff())) {
            onOff();
        } else {
            setState('failed');
        }
    };

    return (
        <Dialog
            open={open}
            onOpenChange={(next) => {
                setState('asking');
                onOpenChange(next);
            }}
        >
            <DialogContent style={surface.style} className={surface.className}>
                <DialogHeader>
                    <DialogTitle>Turn off NowStream?</DialogTitle>
                    <DialogDescription>
                        It stops on this computer and on any phone, tablet or TV
                        using it. Your channels and favourites are kept.
                    </DialogDescription>
                </DialogHeader>
                {state === 'failed' && (
                    <p
                        role="alert"
                        className="text-sm text-destructive-foreground"
                    >
                        NowStream did not turn off. Try again.
                    </p>
                )}
                <DialogFooter>
                    <Button
                        variant="secondary"
                        onClick={() => onOpenChange(false)}
                    >
                        Keep watching
                    </Button>
                    <Button
                        disabled={state === 'stopping'}
                        onClick={() => void turnOff()}
                    >
                        {state === 'stopping' ? <Spinner /> : <Power />}
                        Turn off
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

export function TurnedOff({ surface }: { surface: Theme['surface'] }) {
    return (
        <main
            style={surface.style}
            className={cn(
                surface.className,
                'flex min-h-dvh flex-col items-center justify-center gap-4 bg-linear-to-b from-guide-from to-guide-to p-6 text-center',
            )}
        >
            <Brand />
            <h1 className="text-3xl font-semibold tracking-tight">
                NowStream is off
            </h1>
            <p className="max-w-sm text-muted-foreground">
                You can close this page. To watch again, open NowStream on this
                computer as you did before.
            </p>
        </main>
    );
}
