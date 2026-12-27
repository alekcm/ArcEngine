// Where the battle portraits are cut from: the geometry of the printed character plates, kept apart
// from the cutter (tools/planshets.mjs) so the numbers can be checked without `sharp`.
//
// A plate (Witcher/Ведьмаки/<school>.jpg, Witcher/Маги/<mage>.jpg — 2048 × 2048 photos of the board)
// has the illustration in a window at the top left; on top of the picture the board prints its own
// furniture: the shield/energy scale (a column of pentagons or pips with 0…4), the school emblem
// (a big gold medallion at the top right), the name plate and the wooden frame around everything.
// Cutting a plain rectangle out of that drags the furniture into the portrait, which is exactly what
// the screen looked like before: a gold emblem in the corner, pentagons down the side, and — because
// the whole board was scaled to fit — the character's armpit in the middle of the frame.
//
// So every hero gets four numbers (the window), a head box (the crop is centred on it) and the list
// of printed pieces that sit on the picture. New plate → measure the same three things on it.
export const PLATES = {
    wolf: {
        file: 'Ведьмаки/Волк.jpg',
        win: [105, 15, 555, 720], head: [218, 150, 300, 250],
        emblem: [438, 10, 267, 330],
    },
    cat: {
        file: 'Ведьмаки/Кошка.jpg',
        win: [60, 20, 470, 720], head: [230, 140, 330, 230],
        emblem: [422, 10, 198, 330],
    },
    bear: {
        file: 'Ведьмаки/Медведь.jpg',
        win: [30, 15, 470, 715], head: [218, 105, 300, 205],
        emblem: [422, 10, 198, 330],
    },
    viper: {
        file: 'Ведьмаки/Змея.jpg',
        win: [55, 25, 470, 720], head: [320, 245, 410, 345],
        emblem: [436, 10, 184, 330],
    },
    griffin: {
        file: 'Ведьмаки/Грифон.jpg',
        win: [60, 15, 470, 715], head: [350, 195, 450, 290],
        emblem: [456, 10, 164, 330],
    },
    ciri: {
        file: 'Ведьмаки/Цири.jpg',
        win: [60, 15, 470, 715], head: [300, 240, 390, 340],
        emblem: [442, 10, 178, 330],
    },
    manticore: {
        file: 'Ведьмаки/Мантикора.jpg',
        win: [60, 15, 470, 715], head: [255, 175, 345, 285],
        emblem: [444, 10, 176, 330],
    },
    alzur: {
        file: 'Маги/Альзур.jpg',
        win: [60, 20, 470, 715], head: [235, 165, 320, 285],
        emblem: [440, 10, 180, 330],
    },
    ardea: {
        file: 'Маги/Ардея.jpg',
        win: [60, 20, 470, 715], head: [250, 215, 340, 330],
        emblem: [434, 10, 186, 330],
    },
    gehira: {
        file: 'Маги/Гехира.jpg',
        win: [60, 20, 470, 715], head: [270, 120, 350, 230],
        emblem: [438, 10, 182, 330],
    },
    otar: {
        file: 'Маги/Отар.jpg',
        win: [60, 20, 470, 715], head: [235, 55, 330, 180],
        emblem: [424, 10, 196, 330],
    },
    philippa: {
        file: 'Маги/Филиппа.jpg',
        win: [60, 20, 470, 715], head: [300, 170, 380, 290],
        emblem: [478, 10, 142, 330],
    },
};

/** The printed scale: a column of pentagons (witcher) or energy pips (mage) on the card's left edge.
 * Its right edge stops 20 px short of the face — the column is filled anyway, and a wider mask would
 * eat the character. Everything left of it is print, everything right of it is picture. */
export function scaleRect({ win, head }) {
    const [L, , , B] = win;
    return [L - 14, 200, Math.min(head[0] - 20, L + 130) - (L - 14), Math.min(515, B - 200)];
}

/** Everything printed on top of the picture: the scale on the left and the gold emblem on the right. */
export function printRects(plate) {
    return [scaleRect(plate), plate.emblem];
}

// Bust frame: 4:3, the head centre at 44 % of the width and 36 % of the height — a little room above
// the skull, the chest below. Small enough that the face, not the torso, is the subject.
export const BUST = { w: 240, h: 180, headX: 0.44, headY: 0.36 };
const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);

/** The bust rectangle of a plate: centred on the head, kept inside the illustration window. */
export function bustRect({ win, head }) {
    const [L, T, R, B] = win;
    const cx = (head[0] + head[2]) / 2, cy = (head[1] + head[3]) / 2;
    const x = Math.round(clamp(cx - BUST.w * BUST.headX, L + 6, Math.max(L + 6, R - 6 - BUST.w)));
    const y = Math.round(clamp(cy - BUST.h * BUST.headY, T + 6, Math.max(T + 6, B - 6 - BUST.h)));
    return [x, y, BUST.w, BUST.h];
}

/** The tall rectangle: from just past the printed scale to the frame, down to the name plate. */
export function tallRect(plate) {
    const [T, R, B] = [plate.win[1], plate.win[2], plate.win[3]];
    const [sx, , sw] = scaleRect(plate);
    // The crop starts where the fill starts: left of it only the printed scale, which is painted over.
    const left = Math.round(sx + sw + 4);
    return [left, Math.round(T + 6), Math.round(R - 6 - left), Math.round(B - 6 - T)];
}
