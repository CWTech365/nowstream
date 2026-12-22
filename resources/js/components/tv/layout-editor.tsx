import { ArrowDown, ArrowUp, ArrowUpToLine, Eye, EyeOff } from 'lucide-react';
import type { MouseEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { inOrder, moveTo } from '@/lib/layout';
import type { Layout } from '@/lib/layout';

type Choice = 'channels' | 'preview' | 'categories' | 'size';

const labels: {
    [Key in Choice]: { title: string; options: [Layout[Key], string][] };
} = {
    channels: {
        title: 'Channels',
        options: [
            ['list', 'List'],
            ['grid', 'Logos'],
            ['compact', 'Compact'],
        ],
    },
    preview: {
        title: 'Small picture',
        options: [
            ['left', 'Left'],
            ['top', 'Top'],
            ['right', 'Right'],
            ['hidden', 'Off'],
        ],
    },
    categories: {
        title: 'Categories',
        options: [
            ['side', 'Side'],
            ['top', 'Top'],
            ['hidden', 'Off'],
        ],
    },
    size: {
        title: 'Size',
        options: [
            ['small', 'Small'],
            ['normal', 'Normal'],
            ['large', 'Large'],
            ['huge', 'TV'],
        ],
    },
};

const details: [keyof Layout['show'], string][] = [
    ['numbers', 'Channel numbers'],
    ['logos', 'Logos'],
    ['details', 'Country and quality'],
    ['clock', 'Clock'],
];

export function LayoutEditor({
    layout,
    onChange,
    wide,
    categories,
    onClose,
}: {
    layout: Layout;
    onChange: (layout: Layout | null) => void;
    wide: boolean;
    categories: string[];
    onClose: () => void;
}) {
    const ordered = inOrder(
        categories.map((name) => ({ name })),
        layout.order,
    ).map(({ name }) => name);

    const choice = (key: Choice, leaveOut: string[] = []) => {
        const { title, options } = labels[key];

        return (
            <div className="space-y-1.5">
                <h3 id={`layout-${key}`} className="text-sm font-semibold">
                    {title}
                </h3>
                <ToggleGroup
                    type="single"
                    variant="outline"
                    // Up and down stay free, to move to the next choice.
                    orientation="horizontal"
                    aria-labelledby={`layout-${key}`}
                    // A phone shows categories on top when they are set to the side.
                    value={leaveOut.includes(layout[key]) ? 'top' : layout[key]}
                    onValueChange={(value) =>
                        value && onChange({ ...layout, [key]: value })
                    }
                >
                    {options
                        .filter(([value]) => !leaveOut.includes(value))
                        .map(([value, label]) => (
                            <ToggleGroupItem
                                key={value}
                                value={value}
                                className="px-3 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
                            >
                                {label}
                            </ToggleGroupItem>
                        ))}
                </ToggleGroup>
            </div>
        );
    };

    const move = (event: MouseEvent, name: string, place: number) => {
        const button = event.currentTarget as HTMLElement;
        onChange({ ...layout, order: moveTo(ordered, name, place) });
        // Moving the row on the page would otherwise lose the focus.
        requestAnimationFrame(() => {
            button.focus();
            button.scrollIntoView({ block: 'nearest' });
        });
    };

    return (
        <>
            <DialogHeader>
                <DialogTitle>Layout</DialogTitle>
                <DialogDescription>
                    Changes show straight away and are kept on this device.
                </DialogDescription>
            </DialogHeader>

            <div className="grid gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
                <div className="space-y-4">
                    {choice('channels')}
                    {choice('size')}
                </div>
                <div className="space-y-4">
                    {wide && choice('preview')}
                    {choice('categories', wide ? [] : ['side'])}
                    <fieldset className="space-y-2">
                        <legend className="mb-1.5 text-sm font-semibold">
                            Show
                        </legend>
                        {details
                            .filter(
                                ([key]) =>
                                    // Tiles are their logos, and phones have
                                    // their own clock.
                                    !(
                                        (key === 'logos' &&
                                            layout.channels === 'grid') ||
                                        (key === 'clock' && !wide)
                                    ),
                            )
                            .map(([key, label]) => (
                                <label
                                    key={key}
                                    className="flex items-center gap-2 text-sm"
                                >
                                    <Checkbox
                                        checked={layout.show[key]}
                                        onCheckedChange={(checked) =>
                                            onChange({
                                                ...layout,
                                                show: {
                                                    ...layout.show,
                                                    [key]: checked === true,
                                                },
                                            })
                                        }
                                    />
                                    {label}
                                </label>
                            ))}
                    </fieldset>
                </div>

                {layout.categories !== 'hidden' && ordered.length > 0 && (
                    <section
                        aria-labelledby="layout-order"
                        className="space-y-1.5"
                    >
                        <h3 id="layout-order" className="text-sm font-semibold">
                            Category order
                        </h3>
                        <ol className="max-h-56 divide-y overflow-y-auto rounded-md border text-sm">
                            {ordered.map((name, index) => {
                                const label =
                                    name === 'Undefined' ? 'Other' : name;
                                const hidden = layout.without.includes(name);

                                return (
                                    <li
                                        key={name}
                                        className="flex items-center gap-0.5 py-0.5 pr-1 pl-3 [&_button]:size-8"
                                    >
                                        <span
                                            className={
                                                hidden
                                                    ? 'flex-1 truncate text-muted-foreground line-through'
                                                    : 'flex-1 truncate'
                                            }
                                        >
                                            {label}
                                        </span>
                                        <Button
                                            variant="ghost"
                                            size="icon"
                                            aria-label={`Move ${label} to the top`}
                                            aria-disabled={index === 0}
                                            onClick={(event) =>
                                                move(event, name, 0)
                                            }
                                        >
                                            <ArrowUpToLine />
                                        </Button>
                                        <Button
                                            variant="ghost"
                                            size="icon"
                                            aria-label={`Move ${label} up`}
                                            aria-disabled={index === 0}
                                            onClick={(event) =>
                                                move(event, name, index - 1)
                                            }
                                        >
                                            <ArrowUp />
                                        </Button>
                                        <Button
                                            variant="ghost"
                                            size="icon"
                                            aria-label={`Move ${label} down`}
                                            aria-disabled={
                                                index === ordered.length - 1
                                            }
                                            onClick={(event) =>
                                                move(event, name, index + 1)
                                            }
                                        >
                                            <ArrowDown />
                                        </Button>
                                        <Button
                                            variant="ghost"
                                            size="icon"
                                            aria-label={`Show ${label}`}
                                            aria-pressed={!hidden}
                                            onClick={() =>
                                                onChange({
                                                    ...layout,
                                                    without: hidden
                                                        ? layout.without.filter(
                                                              (other) =>
                                                                  other !==
                                                                  name,
                                                          )
                                                        : [
                                                              ...layout.without,
                                                              name,
                                                          ],
                                                })
                                            }
                                        >
                                            {hidden ? <EyeOff /> : <Eye />}
                                        </Button>
                                    </li>
                                );
                            })}
                        </ol>
                    </section>
                )}
            </div>

            <div className="flex gap-2">
                <Button onClick={onClose}>Done</Button>
                <Button variant="ghost" onClick={() => onChange(null)}>
                    Use the standard layout
                </Button>
            </div>
        </>
    );
}
