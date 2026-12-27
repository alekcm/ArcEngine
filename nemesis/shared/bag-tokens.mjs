// Public display helpers. A token's value is shown only after that token is drawn.
const LABELS = { blank: 'Пустой жетон', larva: 'Личинка', crawler: 'Ползун', adult: 'Взрослый', drone: 'Дрон', queen: 'Королева', redMetagorger: 'Красный глодатель', blueMetagorger: 'Синий глодатель', shambler: 'Падальщик', breeder: 'Свежеватель', fleshbeast: 'Мясной зверь', butcher: 'Мясник', nightmare: 'Кошмар', madness: 'Безумие', stinkhorn: 'Отросток', deathcap: 'Шляпка', chyQueen: 'Королева хитридов' };
const ICONS = { blank: '○', larva: '🐛', crawler: '🦎', adult: '👾', drone: '🦂', queen: '👑', redMetagorger: '🔴', blueMetagorger: '🔵', shambler: '👾', breeder: '👾', fleshbeast: '👾', butcher: '👾', nightmare: '🌑', madness: '🧠', stinkhorn: '🍄', deathcap: '🍄', chyQueen: '👑' };
export function bagTokenType(token) {
    if (typeof token === 'string') return token;
    if (!token || typeof token !== 'object') return '';
    return token.type || (token.madness !== undefined ? 'madness' : token.value !== undefined ? 'nightmare' : '');
}
export function bagTokenLabel(token) {
    const type = bagTokenType(token);
    const name = LABELS[type] || type || 'Жетон';
    return token && typeof token === 'object' && token.value !== undefined ? name + ' · ' + token.value : name;
}
// Tokens with a hand-drawn glyph of their own: the client maps the name through its icon set, so the
// two Metagorgers stop being a bare red/blue circle on the table.
// `stinkhorn` is the chytrid outgrowth: a mushroom emoji made it look like the Deathcap figure,
// so the token now shows the drawn outgrowth instead.
const GLYPHS = { redMetagorger: 'metagorgerRed', blueMetagorger: 'metagorgerBlue', stinkhorn: 'outgrowth' };
export function bagTokenGlyph(token) { return GLYPHS[bagTokenType(token)] || null; }
export function bagTokenIcon(token) { return ICONS[bagTokenType(token)] || '🎒'; }
export function bagTokenCounts(bag) {
    const counts = {};
    for (const token of bag) { const type = bagTokenType(token); if (type) counts[type] = (counts[type] || 0) + 1; }
    return counts;
}
