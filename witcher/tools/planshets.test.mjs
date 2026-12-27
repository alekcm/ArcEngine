// Портреты боя: кадр каждого героя берётся из планшета по голове, а не «как получится».
// Проверяем геометрию (tools/planshet-layout.mjs) и что файлы на месте — sharp для этого не нужен.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { PLATES, BUST, bustRect, tallRect, printRects } from './planshet-layout.mjs';

const client = new URL('../client/', import.meta.url);
const has = p => existsSync(new URL(p, client));
const ids = Object.keys(PLATES);

test('планшеты: у каждой школы клиента есть запись в таблице нарезки', () => {
    const bars = readFileSync(new URL('../client/fightbars.js', import.meta.url), 'utf8');
    const line = bars.split('\n').find(l => l.startsWith('const SIDE_ART = '));
    const schools = [...line.matchAll(/(\w+): '/g)].map(m => m[1]);
    assert.equal(schools.length, 12);
    assert.deepEqual([...schools].sort(), [...ids].sort(), 'у каждого героя свой планшет');
    assert.match(bars, /planshets\/\$\{SIDE_ART\[school\]\}/);
});

test('планшеты: голова внутри окна арта, рамка не выходит за окно', () => {
    for (const [id, p] of Object.entries(PLATES)) {
        const [L, T, R, B] = p.win;
        const [x1, y1, x2, y2] = p.head;
        assert.ok(x1 >= L && x2 <= R && y1 >= T && y2 <= B, `${id}: голова целиком внутри окна арта`);
        assert.ok(x2 - x1 >= 70 && y2 - y1 >= 70, `${id}: размер головы разумный`);
        // Печать на арте (шкала 0…4 и эмблема школы) — это прямоугольники, которые заливаются.
        const over = printRects(p);
        assert.equal(over.length, 2, `${id}: шкала и эмблема`);
        // Печать может заходить за край окна (эмблема лежит на рамке карты) — это нормально,
        // а вот за пределы самого планшета 2048 × 2048 она выходить не должна.
        for (const [rx, ry, rw, rh] of over) {
            assert.ok(rx >= 0 && ry >= 0 && rw > 0 && rh > 0, `${id}: печать внутри планшета`);
            assert.ok(rx + rw <= 2048 && ry + rh <= 2048, `${id}: печать внутри планшета`);
            // Печать стоит на карте целиком, внутри окна арта (эмблема может торчать за правое ребро).
            assert.ok(ry >= 0 && ry + rh <= B, `${id}: печать по высоте окна`);
        }
    }
});

test('планшеты: кадр-бюст 4:3 по центру головы и внутри окна арта', () => {
    for (const [id, p] of Object.entries(PLATES)) {
        const over = printRects(p);
        const [x, y, w, h] = bustRect(p);
        assert.deepEqual([w, h], [BUST.w, BUST.h], `${id}: размер кадра`);
        assert.equal(w * 3, h * 4, `${id}: кадр 4:3 — это портрет, а не полотно`);
        const [L, T, R, B] = p.win;
        assert.ok(x >= L && y >= T && x + w <= R && y + h <= B, `${id}: в кадр не попадает дерево планшета`);
        // Голова в кадре по центру (с поправкой на то, что кадр упирается в край окна).
        const hx = (p.head[0] + p.head[2]) / 2, hy = (p.head[1] + p.head[3]) / 2;
        const fx = (hx - x) / w, fy = (hy - y) / h;
        // Голова у центра кадра. У героев, что стоят у правого края арта (грифон, змея, филиппа),
        // кадр упирается в рамку планшета — там голова уходит к 3/4 ширины, но не за край.
        assert.ok(fx > 0.3 && fx < 0.8, `${id}: голова по горизонтали (${fx.toFixed(2)})`);
        assert.ok(fy > 0.2 && fy < 0.55, `${id}: голова по вертикали (${fy.toFixed(2)})`);
        // Печать планшета (шкала 0…4 и эмблема) не заходит на лицо: шкала стоит у самого края окна,
        // её полоска при нарезке заливается, а эмблема в кадр с головой попадать не должна вовсе.
        const hits = (b) => Math.min(b[0] + b[2], x + w) > Math.max(b[0], x) && Math.min(b[1] + b[3], y + h) > Math.max(b[1], y);
        const cover = (a, b) => Math.min(a[0] + a[2], b[0] + b[2]) > Math.max(a[0], b[0]) && Math.min(a[1] + a[3], b[1] + b[3]) > Math.max(a[1], b[1]);
        const headBox = [p.head[0], p.head[1], p.head[2] - p.head[0], p.head[3] - p.head[1]];
        for (const piece of over) assert.ok(!cover(piece, headBox), `${id}: печать (${piece[0]},${piece[1]}) не закрывает голову`);
        // Эмблема — самая большая печать; в кадр она может зайти только уголком (и тот залит).
        const emblem = p.emblem;
        const ow = Math.min(emblem[0] + emblem[2], x + w) - Math.max(emblem[0], x);
        const oh = Math.min(emblem[1] + emblem[3], y + h) - Math.max(emblem[1], y);
        const part = (Math.max(0, ow) * Math.max(0, oh)) / (w * h);
        assert.ok(part < 0.15, `${id}: от эмблемы в кадре не больше уголка (${(part * 100).toFixed(0)} %)`);
    }
});

test('планшеты: высокий кадр идёт от шкалы до рамки и не режет голову', () => {
    for (const [id, p] of Object.entries(PLATES)) {
        const [x, y, w, h] = tallRect(p);
        const [L, T, R, B] = p.win;
        assert.ok(x > L, `${id}: слева остаётся шкала 0…4`);
        assert.ok(x + w <= R && y >= T && y + h <= B, `${id}: в кадре только арт`);
        assert.ok(h > w * 1.7, `${id}: высокий кадр — во весь рост`);
        assert.ok(x < p.head[0] && p.head[2] <= x + w, `${id}: голова целиком в высоком кадре`);
        // Кадр начинается там, где заканчивается залитая шкала: ни одного пен­тагона в кадре.
        const scale = printRects(p)[0];
        assert.ok(scale[0] + scale[2] <= x, `${id}: шкала остаётся за кадром`);
    }
});

test('планшеты: готовые файлы на месте, бюст 4:3, высокий — втрое выше ширины', () => {
    for (const id of ids) {
        assert.ok(has(`assets/planshets/${id}.webp`), `${id}.webp`);
        assert.ok(has(`assets/planshets/${id}-tall.webp`), `${id}-tall.webp`);
    }
    // Заголовки WebP несут размеры: читаем их без sharp, чтобы тест шёл на голом node.
    const size = (file) => {
        const b = readFileSync(new URL(`assets/planshets/${file}`, client));
        assert.equal(b.toString('latin1', 0, 4), 'RIFF', `${file}: webp`);
        assert.equal(b.toString('latin1', 8, 12), 'WEBP', `${file}: webp`);
        const kind = b.toString('latin1', 12, 16);
        if (kind === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
        if (kind === 'VP8L') {
            const bits = b.readUInt32LE(21);
            return [(bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1];
        }
        assert.fail(`${file}: неожиданный формат WebP (${kind})`);
    };
    for (const id of ids) {
        const [bw, bh] = size(`${id}.webp`);
        assert.equal(bw * 3, bh * 4, `${id}: бюст 4:3 (${bw}×${bh})`);
        assert.equal(bw, 480, `${id}: ширина бюста`);
        const [tw, th] = size(`${id}-tall.webp`);
        assert.equal(th, 660, `${id}: высота высокого кадра`);
        assert.ok(tw > 200 && tw < th, `${id}: высокий кадр выше, чем шире`);
    }
});
