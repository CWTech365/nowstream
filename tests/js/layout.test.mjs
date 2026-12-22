import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    fitLayout,
    inOrder,
    moveTo,
    readLayout,
    standardLayout,
} from '../../resources/js/lib/layout.ts';

test('uses the standard layout when nothing usable is saved', () => {
    for (const saved of [null, '', 'not json', 'null', '[]', '"grid"']) {
        assert.deepEqual(readLayout(saved), standardLayout, String(saved));
    }
});

test('keeps the parts it understands and ignores the rest', () => {
    const layout = readLayout(
        JSON.stringify({
            channels: 'grid',
            preview: 'ceiling',
            show: { clock: false, logos: 'maybe', weather: true },
            order: ['News', 7, 'News', 'Kids'],
        }),
    );

    assert.deepEqual(layout, {
        ...standardLayout,
        channels: 'grid',
        show: { numbers: true, logos: true, details: true, clock: false },
        order: ['News', 'Kids'],
    });
});

test('a phone keeps the picture on top and never puts categories beside it', () => {
    const saved = { ...standardLayout, preview: 'hidden' };

    assert.deepEqual(fitLayout(saved, true), saved);
    assert.equal(fitLayout(saved, false).preview, 'top');
    assert.equal(fitLayout(saved, false).categories, 'top');
    assert.equal(
        fitLayout({ ...saved, categories: 'hidden' }, false).categories,
        'hidden',
    );
});

test('categories follow the chosen order, with new ones after', () => {
    const categories = ['Auto', 'Kids', 'Movies', 'News'].map((name) => ({
        name,
    }));

    assert.deepEqual(
        inOrder(categories, ['News', 'Gone', 'Kids']).map(({ name }) => name),
        ['News', 'Kids', 'Auto', 'Movies'],
    );
});

test('moves a category up, down and to the top', () => {
    const all = ['Auto', 'Kids', 'News'];

    assert.deepEqual(moveTo(all, 'News', 1), ['Auto', 'News', 'Kids']);
    assert.deepEqual(moveTo(all, 'Auto', 1), ['Kids', 'Auto', 'News']);
    assert.deepEqual(moveTo(all, 'News', 0), ['News', 'Auto', 'Kids']);
    assert.deepEqual(moveTo(all, 'Auto', -1), all);
});
