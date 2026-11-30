import fs from 'node:fs';
import path from 'node:path';

const CARDS_FILE = 'data/cards/index.json';
const JOURNAL_FILE = 'data/books/research-journal.md';
const SECRETS_FILE = 'data/books/book-of-secrets.md';
const RULES_FILE = 'data/rules/rulebook.md';

console.log('Loading source text files...');
const cardsIndex = JSON.parse(fs.readFileSync(CARDS_FILE, 'utf8')).cards;
const journalText = fs.readFileSync(JOURNAL_FILE, 'utf8');
const secretsText = fs.readFileSync(SECRETS_FILE, 'utf8');
const rulesText = fs.readFileSync(RULES_FILE, 'utf8');

// 1. Process Locations
const locations = {};
// Map of known location numbers and their canonical data
const LOCATIONS_DEF = {
  101: { name: 'Деревня Куанахт', n: 102, w: 103, e: 104, s: 105, hasMenhir: true, menhirDial: 8, hasDream: true, action: 'Поселение: отдых и торговля' },
  102: { name: 'Высохшее озеро', s: 101, e: 106, action: '072: Отдых у впадины: получите 1 еду, потеряйте 1 энергию' },
  103: { name: 'Червивый лес', e: 101, s: 107, action: 'Поиск грибов и ягод: получите 1 еду' },
  104: { name: 'Курганы предтеч', w: 101, e: 106, action: 'Обыск древних могил: возьмите серую встречу' },
  105: { name: 'Брошенные мечи', n: 101, e: 106, w: 107, action: 'Дом кузнеца: починка снаряжения' },
  106: { name: 'Кровавая долина', w: 104, n: 102, hasMenhir: true, menhirDial: 6, action: 'Обыск мертвецов: получите 1 золото' },
  107: { name: 'Бельмо', n: 103, e: 105, s: 108, hasMenhir: true, menhirDial: 6, action: 'Помощь больным: получите 1 славу' },
  108: { name: 'Первый оплот', n: 107, e: 109, action: 'Охрана руин: тренировка' },
  109: { name: 'Фаршир', w: 108, action: 'Городские ярмарки: торговля' },
  110: { name: 'Кладбище кораблей', action: 'Обыск обломков' },
  117: { name: 'Ступени титанов', action: 'Восхождение на утес' },
  120: { name: 'Упавший дольмен', action: 'Святилище предтеч' },
  121: { name: 'Погибший Куанахт', action: 'Руины деревни' },
  122: { name: 'Высохшее озеро (искаженное)', action: 'Пустошь' },
  123: { name: 'Утонувшие курганы', action: 'Болотистые могильники' },
  131: { name: 'Тимберуолл', action: 'Осажденная крепость' },
  134: { name: 'Фальфуар', action: 'Убежище беженцев' },
  137: { name: 'Павший Тимберуолл', action: 'Дымящиеся руины' },
  142: { name: 'Кроткий лик', action: 'Священный курган' },
  147: { name: 'Пустой двор', action: 'Заброшенный трактир' },
  152: { name: 'Полпуть', action: 'Перекресток дорог' },
  175: { name: 'Арена гладиаторов', action: 'Поединок' },
  180: { name: 'Аванпост Оррина', action: 'Секретная кузница' },
  190: { name: 'Камелот', action: 'Столица Авалона' },
  195: { name: 'Осаждённый Камелот', action: 'Последний рубеж' },
  199: { name: 'Туатан', action: 'Сердце искаженья' }
};

// Find matching card IDs for locations
for (const [id, c] of Object.entries(cardsIndex)) {
  if (c.kind === 'location') {
    const text = c.ocr?.text || '';
    for (const [num, def] of Object.entries(LOCATIONS_DEF)) {
      if (text.includes(def.name) || text.includes(String(num))) {
        if (!def.cardId) def.cardId = id;
        def.file = c.file;
        def.image = '/images/' + path.basename(c.file);
      }
    }
  }
}

// 2. Process Characters
const CHARACTERS_DEF = {
  beor: {
    id: 'beor',
    name: 'Беор',
    title: 'Кузнец из Куанахта',
    color: 'brown',
    colorCode: 'К',
    energy: 6,
    maxEnergy: 6,
    health: 11,
    terror: 0,
    traits: { aggression: 2, courage: 1, practicality: 1, empathy: 0, caution: 0, spirituality: 0 },
    resources: { food: 3, wealth: 1, exp: 0, magic: 0, glory: 0 },
    action: { name: 'Ковка', desc: 'Возьмите 3 случайных созидаемых предмета и выберите один. (Только в поселении.)' },
    flaw: { name: 'Гнойная рана', desc: 'Теряйте 1 здоровье всякий раз, становясь измождённым.' },
    model: '/data/3d/models/beor.obj',
    texture: '/data/3d/textures/beor.png'
  },
  ailei: {
    id: 'ailei',
    name: 'Айлей',
    title: 'Ученица жрицы',
    color: 'green',
    colorCode: 'З',
    energy: 7,
    maxEnergy: 7,
    health: 9,
    terror: 0,
    traits: { aggression: 0, courage: 0, practicality: 0, empathy: 1, caution: 2, spirituality: 1 },
    resources: { food: 3, wealth: 0, exp: 0, magic: 0, glory: 1 },
    action: { name: 'Исцеление', desc: 'Восстановите 1 здоровье себе или союзнику в своей локации. (Только не в поселении.)' },
    flaw: { name: 'Травма', desc: 'Не уменьшайте ужас, отдыхая в локации без активного менгира.' },
    model: '/data/3d/models/ailei.obj',
    texture: '/data/3d/textures/ailei.png'
  },
  maggot: {
    id: 'maggot',
    name: 'Червяк',
    title: 'Изгнанный друид',
    color: 'blue',
    colorCode: 'Г',
    energy: 6,
    maxEnergy: 6,
    health: 8,
    terror: 0,
    traits: { aggression: 0, courage: 0, practicality: 1, empathy: 1, caution: 0, spirituality: 2 },
    resources: { food: 2, wealth: 0, exp: 0, magic: 2, glory: 0 },
    action: { name: 'Медитация', desc: 'Получите 1 магию. (Если у вас не более 4 магии.)' },
    flaw: { name: 'Пристрастие', desc: 'Во время сна подбросьте счетчик. Череп: прочтите кошмар вместо сна.' },
    model: '/data/3d/models/maggot.obj',
    texture: '/data/3d/textures/maggot.png'
  },
  arev: {
    id: 'arev',
    name: 'Арев',
    title: 'Наёмник-охотник',
    color: 'gray',
    colorCode: 'С',
    energy: 7,
    maxEnergy: 7,
    health: 10,
    terror: 0,
    traits: { aggression: 1, courage: 1, practicality: 2, empathy: 0, caution: 1, spirituality: 0 },
    resources: { food: 3, wealth: 0, exp: 0, magic: 1, glory: 0 },
    action: { name: 'Следопыт', desc: 'При переходе в новую локацию возьмите 1 случайную карту из колоды встреч и положите под низ.' },
    flaw: { name: 'Тёмное прошлое', desc: 'При получении ужаса получайте на 1 ужас больше, если рядом нет союзников.' },
    model: '/data/3d/models/arev.obj',
    texture: '/data/3d/textures/arev.png'
  },
  niamh: {
    id: 'niamh',
    name: 'Ниав',
    title: 'Следопыт и проводник',
    color: 'red',
    colorCode: 'К',
    energy: 7,
    maxEnergy: 7,
    health: 9,
    terror: 0,
    traits: { aggression: 1, courage: 1, practicality: 1, empathy: 1, caution: 1, spirituality: 1 },
    resources: { food: 2, wealth: 1, exp: 0, magic: 0, glory: 1 },
    action: { name: 'Проводник', desc: 'Вы и союзники в вашей локации тратите на 1 меньше энергии при перемещении командой.' },
    flaw: { name: 'Изгой', desc: 'Вы не можете получать славу при взаимодействии с жителями.' },
    model: '/data/3d/models/niamh.001.obj',
    texture: '/data/3d/textures/niamh.png'
  }
};

// 3. Extract items
const items = [];
for (const [id, c] of Object.entries(cardsIndex)) {
  if (c.kind === 'item-card') {
    const text = c.ocr?.text || '';
    const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
    const name = lines[0] || 'Предмет';
    items.push({
      id,
      name,
      file: c.file,
      image: '/images/' + path.basename(c.file),
      text: lines.slice(1).join(' ')
    });
  }
}
console.log(`Extracted ${items.length} items.`);

// 4. Extract encounters
const encounters = [];
for (const [id, c] of Object.entries(cardsIndex)) {
  const text = c.ocr?.text || '';
  if (c.kind === 'card' && (text.includes('Стойкость') || text.includes('СТОЙКОСТЬ') || text.includes('Тактика:'))) {
    const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
    const name = lines.find(l => l.length > 3 && !l.includes('ВСТРЕЧА') && !l.includes('Стойкость')) || 'Существо';
    let toughness = 5;
    const tm = text.match(/стойкость\s*(\d+)/i) || text.match(/(\d+)\s*стойкость/i);
    if (tm) toughness = parseInt(tm[1], 10);
    encounters.push({
      id,
      name,
      file: c.file,
      image: '/images/' + path.basename(c.file),
      toughness,
      text: lines.join(' ')
    });
  }
}
console.log(`Extracted ${encounters.length} combat encounters.`);

// Write out catalog module
const catalogCode = `// Generated cards and game catalog for Fall of Avalon
export const LOCATIONS = ${JSON.stringify(LOCATIONS_DEF, null, 2)};
export const CHARACTERS = ${JSON.stringify(CHARACTERS_DEF, null, 2)};
export const ITEMS = ${JSON.stringify(items, null, 2)};
export const ENCOUNTERS = ${JSON.stringify(encounters, null, 2)};
`;

fs.writeFileSync('avalon/shared/data/cards-catalog.mjs', catalogCode, 'utf8');
console.log('Successfully wrote avalon/shared/data/cards-catalog.mjs');
