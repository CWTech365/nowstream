import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    contrast,
    findProblems,
    fromCode,
    fromHsl,
    presets,
    themeVariables,
    toCode,
    toHsl,
} from '../../resources/js/lib/theme.ts';

const tones = ['#000000', '#1f3a93', '#7a7a7a', '#808000', '#e0457b', '#ffffff'];
const everyMix = tones.flatMap((background) =>
    tones.flatMap((text) =>
        tones.map((highlight) => ({
            background,
            highlight,
            text,
            playing: highlight,
        })),
    ),
);

// [what is drawn, what it is drawn on, the lowest WCAG AA ratio]
const pairs = [
    ['foreground', 'background', 4.5],
    ['foreground', 'accent', 4.5],
    ['foreground', 'guide-from', 4.5],
    ['muted-foreground', 'background', 4.5],
    ['muted-foreground', 'guide-from', 4.5],
    ['primary-foreground', 'primary', 4.5],
    ['channel-focus-foreground', 'channel-focus', 4.5],
    ['channel-focus', 'guide-from', 3],
    ['channel-playing', 'guide-from', 4.5],
    ['channel-unavailable', 'guide-to', 4.5],
    ['destructive-foreground', 'background', 4.5],
    ['favourite', 'guide-from', 3],
    ['input', 'background', 3],
];

const unreadable = (colours) => {
    const variables = themeVariables(colours);

    return pairs.filter(
        ([front, back, ratio]) =>
            contrast(variables[`--${front}`], variables[`--${back}`]) < ratio,
    );
};

test('measures contrast as WCAG does', () => {
    assert.equal(contrast('#000000', '#ffffff'), 21);
    assert.equal(contrast('#ffffff', '#777777').toFixed(2), '4.48');
});

test('every ready-made theme is readable and raises no warning', () => {
    for (const { name, colours } of presets) {
        assert.deepEqual(findProblems(colours), [], name);
        assert.deepEqual(unreadable(colours), [], name);
    }
});

test('accepting the fixes makes any choice of colours readable', () => {
    for (const picked of everyMix) {
        let colours = picked;

        for (let press = 0; press < 3 && findProblems(colours)[0]; press++) {
            colours = findProblems(colours)[0].fixed;
        }

        assert.deepEqual(findProblems(colours), [], JSON.stringify(picked));
        assert.deepEqual(unreadable(colours), [], JSON.stringify(picked));
    }
});

test('warns about text and highlights that cannot be seen', () => {
    const problems = findProblems({
        background: '#041a3a',
        highlight: '#0c2c59',
        text: '#10305c',
        playing: '#5cc8c2',
    });

    assert.equal(problems.length, 2);
});

test('a theme code brings back the same theme', () => {
    const { colours } = presets[3];

    assert.deepEqual(fromCode(` ${toCode('Sam-s room', colours)} `), {
        name: 'Sam-s room',
        colours,
    });
});

test('refuses text that is not a theme code', () => {
    for (const code of ['', 'NS1-041a3a', 'NS1-red-f4b335-f5edd7-5cc8c2-x']) {
        assert.equal(fromCode(code), null);
    }
});

test('the sliders do not change a colour by themselves', () => {
    for (const colour of ['#f4b335', '#041a3a', '#ffffff', '#808080']) {
        assert.equal(fromHsl(toHsl(colour)), colour);
    }
});
