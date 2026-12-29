import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { loadScripts } from './browser-scripts.mjs';
import { contentTable } from './eu-content-support.mjs';

function ui() {
    const document = { activeElement: null };
    const env = loadScripts(['js/eu/EUData.js', 'js/eu/EULocaleRu.js', 'js/eu/EULocaleRuEvents.js', 'js/eu/EUI18n.js', 'js/eu/EUCardArt.js', 'js/eu/EUGlossary.js', 'js/eu/EUPresentation.js', 'js/eu/EUHud.js', 'js/eu/EUContentUI.js'], { document });
    const hud = env.get('EUHud'), P = env.get('EUPresentation');
    const body = { innerHTML: '', querySelector() { return null; }, querySelectorAll() { return []; } };
    const dialog = { open: false, classList: { remove() {} }, showModal() { this.open = true; }, close() { this.open = false; } };
    hud._els = { dialog, dialogBody: body }; hud._view = { seats: [{ seat: 0, you: true }], mats: {}, turn: { phase: 'action', seat: 0 } };
    hud._events = []; hud._hand = []; hud._eventAvailable = true; hud._eventChoices = {};
    return { hud, P, body, dialog, env, C: env.get('EUContentUI') };
}

test('event artwork, choices, secondary effects and localized ruler appear in the inspection', () => {
    const { hud, body, env } = ui();
    const raw = env.get('EU_DATA').events.cards.find(c => c.id === '404-2');
    hud._events = [{ ...raw, faceUp: true, secondary: { keys: ['unrest', 'dnpr'], order: ['dnpr', 'mortality', 'unrest'], mortality: 'круг', colours: ['blue'] } }];
    hud.openCard(raw.id, 'event');
    assert.match(body.innerHTML, /<img src="assets\/eu\/art\//);
    assert.match(body.innerHTML, /Людовик XVI/);
    assert.equal((body.innerHTML.match(/data-event-outcome=/g) || []).length, 2);
    assert.doesNotMatch(body.innerHTML, /data-event-option/);
    assert.match(body.innerHTML, /Последующие эффекты:/);
    assert.doesNotMatch(body.innerHTML, /основной текст не действует/);
    assert.ok(body.innerHTML.indexOf('data-term="secondaryDnpr"') < body.innerHTML.indexOf('Смертность: Круг'));
    assert.ok(body.innerHTML.indexOf('Смертность: Круг') < body.innerHTML.indexOf('data-term="secondaryUnrest"'));
    const sent = []; hud.onEvent(c => sent.push(c));
    const button = { dataset: { eventPick: raw.id, eventOutcome: 'B' }, disabled: false };
    hud._click({ target: { closest: sel => sel === 'button' ? button : null } });
    assert.equal(sent[0].option, 'B'); assert.equal(sent[0].event, '404-2');
});

test('action-card inspection shows full artwork, usage guidance and bold action names', () => {
    const { hud, body, env } = ui();
    const face = env.get('EU_DATA').cards.cards.find(c => c.group === 'MIL-05');
    hud._hand = [{ ...face, instance: 'test', paid: true, canPlay: true, play: { variants: [{ id: 'play', label: 'Выложить карту на стол', choices: [] }] } }];
    hud.openCard('test', 'hand');
    assert.match(body.innerHTML, /<img src="assets\/eu\/art\/mil-05.jpg"/);
    assert.match(body.innerHTML, /Использований: 4/);
    assert.match(body.innerHTML, /aria-label="1 Военная власть"/);
    assert.match(body.innerHTML, /<strong>Новаторская тактика:<\/strong>/);
    assert.match(body.innerHTML, /Число использований считается отдельно/);
    assert.match(body.innerHTML, /Сыграть карту/);
});

test('character names and battle dice are readable and no internal advisor code is shown', () => {
    const { P, env } = ui();
    assert.equal(P.diceLabel('2 cavalry'), '2 кубика кавалерии');
    assert.equal(P.diceLabel('3 Battle Dice of choice'), '3 кубика на выбор');
    assert.equal(P.characterName('Louis XVI'), 'Людовик XVI');
    assert.equal(P.characterName('Alessandro'), 'Алессандро');
    assert.doesNotMatch(P.characterCardHtml({ name: 'Alessandro', kind: 'advisor', advisor: 'mil2', skill: 2, type: 'mil' }), /mil2/);
    assert.match(P.characterCardHtml({ name: 'Louis XVI', kind: 'leader', dice: '2 cavalry' }), /2 кубика кавалерии/);
    env.get('EUI18n').lang = 'en'; assert.equal(P.characterName('Louis XVI'), 'Louis XVI');
});

test('display card uses and action choices are presented without an ambiguous variant dropdown', () => {
    const { C } = ui();
    const html = C.form({ variants: [{ id: 'a', label: 'Первое', choices: [] }, { id: 'b', label: 'Второе', choices: [] }] }, 'useDisplay', 'MIL-05-1');
    assert.match(html, /data-content-pick="a"/); assert.match(html, /data-content-pick="b"/);
    assert.match(html, /select hidden[^>]*data-content-reward/);
    assert.match(html, /Выполнить действие/);
    assert.match(C.missions({ displayActions: [{ id: 'x', title: 'Military Reforms', remaining: 2, uses: 4, decision: null }], missions: { hand: [], size: 3 } }), /Осталось использований: <b>2 из 4<\/b>/);
});

test('authoritative view supplies private hand uses and even unavailable display cards', () => {
    const T = contentTable(); const face = T.get('EU_DATA').cards.cards.find(c => c.group === 'MIL-05');
    T.s.hands[0] = [{ id: face.id, instance: 'test', paid: true }];
    T.s.mats[0].display = [{ id: face.id, uses: 4, used: 2 }]; T.s.turn.seat = 1;
    const v = T.View.build(T.s, 0);
    assert.equal(v.hand[0].uses, face.uses);
    assert.equal(v.displayActions[0].remaining, 2); assert.equal(v.displayActions[0].uses, 4);
    assert.equal(v.displayActions[0].decision, null);
    assert.equal(T.View.build(T.s, 1).displayActions.length, 0);
});

test('played Development stays in the hand tray, inspects off-turn and updates after use', () => {
    const { hud, body, dialog, env } = ui();
    const face = env.get('EU_DATA').cards.cards.find(c => c.title === 'Development');
    const card = { ...face, remaining: 2, decision: null };
    hud._view.displayActions = [card];
    const count = {}, note = {}, tray = { innerHTML: '' };
    hud.root = { querySelector: s => ({ '[data-hand-count]': count, '[data-hand-note]': note })[s] };
    hud._els.handCards = tray;
    hud.setHand([{ ...face, instance: 'held', paid: true }]);
    assert.match(tray.innerHTML, /data-card-open="held"[\s\S]+data-display-open=/);
    assert.equal(count.textContent, '1');
    hud.setHand([]);
    assert.equal(count.textContent, '0');
    assert.match(note.textContent, /На столе: 1/);
    assert.match(tray.innerHTML, /Осмотреть/);
    const button = { dataset: { displayOpen: card.id } };
    hud._click({ target: { closest: sel => sel === 'button' ? button : null } });
    assert.equal(dialog.open, true);
    assert.match(body.innerHTML, /Осталось использований: <b>2 из/);
    assert.doesNotMatch(body.innerHTML, /data-content-form|data-card-keep|data-card-play|data-card-discard/);
    card.remaining = 1;
    card.decision = { variants: [{ id: 'develop', label: 'Развитие', choices: [] }] };
    hud.setHand([]);
    assert.match(body.innerHTML, /Осталось использований: <b>1 из/);
    assert.match(body.innerHTML, new RegExp(`data-content-form="useDisplay" data-content-id="${card.id}"`));
    assert.match(tray.innerHTML, /Использовать/);
    hud._view.displayActions = [];
    hud.setHand([]);
    assert.equal(dialog.open, false);
    assert.match(tray.innerHTML, /empty-hand/);
});

test('button selection switches the active targets and submits the chosen action', () => {
    const { C } = ui(), sent = [], listeners = {};
    const select = { value: 'a', addEventListener() {} };
    const buttons = ['a', 'b'].map(id => ({ dataset: { contentPick: id }, setAttribute(k, v) { this[k] = v; }, hasAttribute(k) { return k === 'data-content-pick'; } }));
    const target = { dataset: { contentTarget: 'pick' }, value: 'paris', disabled: false, addEventListener() {} };
    const fields = ['a', 'b'].map(id => ({ dataset: { contentVariant: id }, hidden: id !== 'a',
        querySelectorAll(s) { return s === 'select, input, button' && id === 'b' ? [target] : []; }, querySelector() { return null; } }));
    const form = { dataset: { contentForm: 'useDisplay', contentId: 'MIL-05-1' },
        querySelector(s) { return s === '[data-content-reward]' ? select : null; },
        querySelectorAll(s) { return s === '[data-content-variant]' ? fields : s === '[data-content-pick]' ? buttons : s === '[data-content-target]' ? [target] : []; },
        addEventListener(type, cb) { listeners[type] = cb; } };
    const root = { querySelectorAll(s) { return s === '[data-content-form]:not([data-relation-action]):not([data-diplomatic-deal])' ? [form] : []; } };
    C.bind(root, cmd => sent.push(cmd));
    assert.equal(target.disabled, true);
    listeners.click({ target: { closest: () => buttons[1] } });
    assert.equal(fields[0].hidden, true); assert.equal(fields[1].hidden, false); assert.equal(target.disabled, false);
    assert.equal(buttons[1]['aria-pressed'], 'true');
    listeners.submit({ preventDefault() {} });
    assert.equal(sent[0].reward, 'b'); assert.deepEqual(Array.from(sent[0].targets.pick), ['paris']);
});


test('card inspection artwork is displayed whole without enlarging its small source', () => {
    const css = readFileSync(new URL('../assets/eu/eu3d.css', import.meta.url), 'utf8');
    const rule = css.match(/\.detail-illustration img\s*\{([^}]*)\}/);
    assert.ok(rule); assert.match(rule[1], /width:\s*auto/);
    assert.match(rule[1], /height:\s*auto/); assert.match(rule[1], /max-width:\s*40%/);
    assert.doesNotMatch(rule[1], /object-fit:\s*cover/);
    const {hud,body,env}=ui();
    const face=env.get('EU_DATA').cards.cards.find(c=>c.id==='ADM-03-3');
    hud._hand=[{...face,instance:'harvest',paid:true}]; hud.openCard('harvest','hand');
    assert.match(body.innerHTML, /<img src="assets\/eu\/art\/adm-03.jpg"/);
    assert.match(body.innerHTML, /Урожайный год/);
});


test('Exceptional Year explains administrative skill in its interactive tooltip', () => {
    const {hud,body,env}=ui();
    const face=env.get('EU_DATA').cards.cards.find(c=>c.id==='ADM-03-3');
    hud._hand=[{...face,instance:'harvest',paid:true}]; hud.openCard('harvest','hand');
    assert.match(body.innerHTML, /data-term="administrativeSkill">суммарный административный навык<\/span>/i);
    const entry=env.get('EUGlossary').get('administrativeSkill');
    assert.match(entry.summary[0], /правителя.*советника/);
    assert.match(entry.rules[0][0], /2.*1.*3/);
    assert.match(entry.rules[1][0], /советник = 0/); assert.match(entry.rules[2][0], /не тратит/);
    env.get('EUI18n').lang='en'; hud.openCard('harvest','hand');
    assert.match(body.innerHTML, /data-term="administrativeSkill">Administrative Skill Total<\/span>/);
});


test('card heading and artwork share a compact header with a soft edge', () => {
    const {hud,body,env}=ui(), face=env.get('EU_DATA').cards.cards.find(c=>c.id==='DIP-06-4');
    hud._hand=[{...face,instance:'study',paid:true}]; hud.openCard('study','hand');
    assert.match(body.innerHTML, /detail-illustration[\s\S]*?<img[\s\S]*?detail-heading[\s\S]*?Изучение технологий[\s\S]*?<\/div><\/div><div class="detail-copy"/);
    const css=readFileSync(new URL('../assets/eu/eu3d.css', import.meta.url), 'utf8');
    const rule=css.match(/\.detail-illustration img\s*\{([^}]*)\}/);
    assert.ok(rule);
    assert.match(rule[1], /linear-gradient\(to right, transparent 0%, #000 8%, #000 65%, transparent 100%\)/);
    assert.match(rule[1], /linear-gradient\(to bottom/);
    assert.match(rule[1], /mask-composite:\s*intersect/);
});

test('all action-card groups have localized text and every display action shows the right power icon', () => {
    const {hud, body, env, P} = ui(); const cards = env.get('EU_DATA').cards.cards;
    const groups = cards.filter((c, i) => cards.findIndex(x => x.group === c.group) === i);
    assert.equal(groups.length, 26);
    for (const face of groups) {
        assert.ok(P.cardText(face).length, face.group);
        for (const line of P.cardText(face)) for (const [, token] of line.matchAll(/\[([^\]]+)\]/g)) assert.ok(P._tokenSpec(token), face.group + ': ' + token);
        hud._hand = [{ ...face, instance: 'audit', paid: true }]; hud.openCard('audit', 'hand');
        if (face.uses) {
            const text = body.innerHTML.split('<div class="rules-text">')[1].split('</div>')[0];
            const type = {ADM:'adm', DIP:'dip', MIL:'mil'}[face.deck];
            assert.equal((text.match(new RegExp('eu-tok-' + type + ' eu-tok-chip', 'g')) || []).length, 3, face.group);
            assert.doesNotMatch(text, /<strong>\d\s*—/);
        }
    }
});

test('Naval Traditions links pirates and Explore to their explanations', () => {
    const {hud, body, env} = ui(), face = env.get('EU_DATA').cards.cards.find(c => c.group === 'DIP-02');
    hud._hand = [{...face, instance:'naval', paid:true}]; hud.openCard('naval','hand');
    assert.match(body.innerHTML, /data-term="pirates">пирата/);
    assert.match(body.innerHTML, /data-term="act.explore">Исследование/);
    assert.ok(env.get('EUGlossary').get('pirates').summary[0]);
    assert.ok(env.get('EUGlossary').get('act.explore').rules.length);
});

test('Superior Tactics in hand opens the card instead of sending an incomplete play command', () => {
    const {hud, env, body} = ui(), face = env.get('EU_DATA').cards.cards.find(c => c.id === 'MIL-10-1');
    const count = {textContent:''}, note = {textContent:''};
    hud.root = {classList:{toggle(){}}, querySelector(s) { return s === '[data-hand-count]' ? count : s === '[data-hand-note]' ? note : null; }};
    hud._els.handCards = {innerHTML:''};
    hud.setHand([{...face, instance:'tactics', paid:true, canPlay:true, play:null}]);
    assert.match(hud._els.handCards.innerHTML, /data-card-open="tactics"/);
    assert.doesNotMatch(hud._els.handCards.innerHTML, /data-card-play="tactics"/);
    hud.openCard('tactics','hand');
    assert.match(body.innerHTML, /data-card-recruit="tactics"/);
});

test('Counterespionage explains both reaction and covert action and the Spy Network', () => {
    const {hud, body, env} = ui(), face = env.get('EU_DATA').cards.cards.find(c => c.title === 'Counterespionage');
    hud._hand = [{...face, instance:'counter', paid:true}]; hud.openCard('counter','hand');
    assert.match(body.innerHTML, /data-term="covertAction"/);
    assert.match(body.innerHTML, /data-term="reaction"/);
    assert.match(body.innerHTML, /data-term="covertAction">Тайного действия/i);
    assert.match(body.innerHTML, /data-term="spyNetwork">Шпионская сеть/);
    assert.match(body.innerHTML, /data-term="displayCard">заряда/);
});

test('Comet event has an explanatory milestone and compact ordered effect icons', () => {
    const {hud, body, env} = ui(), card = env.get('EU_DATA').events.cards.find(c => c.id === '11A-1');
    hud._events = [{...card, faceUp:true, secondary:card.effects}]; hud.openCard(card.id,'event');
    assert.match(body.innerHTML, /data-term="milestone">вех/);
    assert.match(body.innerHTML, /data-term="secondaryEffects"[^>]*>Последующие эффекты:/);
    assert.ok(body.innerHTML.indexOf('data-term="secondaryUnrest"') < body.innerHTML.indexOf('aria-label="Смертность: Квадрат'));
    assert.doesNotMatch(body.innerHTML, /Игроки бросают кубики мятежников/);
});

test('all event options are localized, and all printed secondary effects have accessible icons', () => {
    const {env, P} = ui(), cards=env.get('EU_DATA').events.cards, gloss=env.get('EUGlossary');
    const ids={unrest:'secondaryUnrest',native:'secondaryNative',lostAtSea:'secondaryLostAtSea',pirates:'secondaryPirates',cardinal:'secondaryCardinal',attrition:'secondaryAttrition',disloyal:'secondaryDisloyal',dnpr:'secondaryDnpr',religious:'secondaryReligious',revolution:'secondaryRevolution',powerStruggle:'secondaryPowerStruggle',mortality:'mortality'};
    assert.ok(cards.length >= 400);
    for (const c of cards) {
        if (c.title) assert.notEqual(P.title(c.title), c.title, c.id + ': title');
        if (c.text) assert.notEqual(P.eventText(c), c.text, c.id + ': shared text');
        for (const [,token] of P.eventText(c).matchAll(/\[([^\]]+)\]/g)) assert.ok(P._tokenSpec(token) && gloss.termForToken(token), c.id + ': ' + token);
        for (const o of c.options || []) {
            const loc = P.eventOption(c.id,o);
            assert.ok(loc.text && loc.text !== o.text, c.id + ':' + o.key);
            for (const [,token] of loc.text.matchAll(/\[([^\]]+)\]/g)) assert.ok(P._tokenSpec(token) && gloss.termForToken(token), c.id + ': ' + token);
        }
        if (!c.effects) continue;
        const html=P.eventSecondaryHtml(c.effects);
        for (const key of c.effects.order || []) {
            assert.ok(ids[key] && gloss.get(ids[key]), c.id + ': ' + key);
            assert.match(html, new RegExp('data-term="' + ids[key] + '"'));
        }
    }
});

test('mortality for all character types uses an accessible shape icon with a tooltip', () => {
    const {P} = ui();
    for (const kind of ['advisor','leader','ruler']) {
        const html=P.characterCardHtml({name:'Test',kind,mortality:'квадрат'});
        assert.match(html, /class="mortality-icon[^\"]*" data-term="mortality"[^>]* tabindex="0"/);
        assert.match(html, /aria-label="Смертность: Квадрат ■"><svg class="mortality-shape mortality-shape-square"/);
        assert.match(html, /fill="none" stroke="currentColor"/);
        assert.doesNotMatch(html, />Смертность:/);
    }
});


test('mortality icons show an outlined skull inside an outlined symbol', () => {
    const {P} = ui();
    for (const [name, shape] of [['круг','circle'], ['квадрат','square'], ['крест','cross'], ['треугольник','triangle'], ['ромб','diamond'], ['звезда','star'], ['щит','shield']]) {
        const html = P.mortalityIcon(name);
        assert.match(html, new RegExp('mortality-shape-' + shape));
        assert.match(html, /class="mortality-skull"/);
        assert.match(html, /class="mortality-symbol"/);
        assert.match(html, /viewBox="-1 -1 26 26"/);
        assert.match(html, /fill="none" stroke="currentColor"/);
        assert.doesNotMatch(html, /fill="currentColor"/);
        assert.match(html, /aria-hidden="true"/);
        assert.doesNotMatch(html, /<mask| id=/);
    }
    const skull = P.mortalityIcon('череп');
    assert.match(skull, /fill="none" stroke="currentColor"/);
    assert.match(skull, /class="mortality-skull"/);
    assert.doesNotMatch(skull, /class="mortality-symbol"|fill="currentColor"/);
});

test('Spy Network link opens its full read-only action card over the existing inspection', () => {
    const {hud, body, dialog, env} = ui();
    const face = env.get('EU_DATA').cards.cards.find(c => c.title === 'Counterespionage');
    hud._hand = [{...face, instance:'counter', paid:true}]; hud.openCard('counter','hand');
    const original = body.innerHTML;
    const referenceBody = {innerHTML:''};
    const referenceCard = {open:false, showModal() { this.open=true; }, close() { this.open=false; }};
    hud._els.referenceCard = referenceCard; hud._els.referenceBody = referenceBody;
    const term = {dataset:{term:'spyNetwork'}, closest: selector => selector === '[data-term]' ? term : null};
    hud._click({target:term, preventDefault(){}, stopPropagation(){}});
    assert.equal(referenceCard.open, true);
    assert.equal(dialog.open, true);
    assert.equal(body.innerHTML, original);
    assert.match(referenceBody.innerHTML, /Шпионская сеть/);
    assert.match(referenceBody.innerHTML, /Справочная копия карты действия/);
    assert.match(referenceBody.innerHTML, /Использований: 4/);
    for (const action of ['Поддержать мятежников','Посеять смуту','Подорвать репутацию']) assert.match(referenceBody.innerHTML.replace(/<[^>]+>/g, ''), new RegExp(action));
    assert.match(referenceBody.innerHTML, /data-term="dip"/);
    assert.doesNotMatch(referenceBody.innerHTML, /data-card-play|data-card-keep|data-card-appoint/);
    const close = {dataset:{referenceClose:''}};
    hud._click({target:{closest: sel => sel === '[data-reference-close]' ? close : null}, preventDefault(){}, stopPropagation(){}});
    assert.equal(referenceCard.open,false); assert.equal(dialog.open,true);
});

test('colonization window lets players choose how many colonists to spend', () => {
    const {hud, body, dialog} = ui();
    hud._view.mats[0] = {id:'france', colonists:3, monarch:{adm:6}};
    hud._view.economy = {colonizeCost:4};
    const commands = []; hud.onContent(cmd => commands.push(cmd));
    hud.openColonize(hud._view, 'ANTILLES');
    assert.equal(dialog.open,true);
    assert.match(body.innerHTML, /Каждый колонист заменяет одно очко административной власти/);
    assert.match(body.innerHTML, /data-colonize-count="2"/);
    assert.doesNotMatch(body.innerHTML, /data-colonize-count="4"/);
    hud._view.mats[0].monarch.adm=2;
    hud.openColonize(hud._view,'ANTILLES');
    assert.match(body.innerHTML,/data-colonize-count="1" disabled/);
    assert.match(body.innerHTML,/data-colonize-count="2" ><b>Основать город/);
    const b = { dataset:{colonizeArea:'ANTILLES',colonizeCount:'2'}, disabled:false };
    hud._click({target:{closest:sel => sel === 'button' ? b : null}});
    assert.equal(JSON.stringify(commands[0]), JSON.stringify({t:'colonize',area:'ANTILLES',colonists:2}));
    assert.equal(dialog.open,false);
    hud._view.economy.colonizeCost = 3; hud._view.mats[0].colonists = 5;
    hud.openColonize(hud._view,'ANTILLES');
    assert.match(body.innerHTML, /data-colonize-count="3"/);
    assert.doesNotMatch(body.innerHTML, /data-colonize-count="4"/);
});

test('Commercial Growth explains expanded trade and links to a read-only Development card', () => {
    const {hud, body, dialog, env} = ui();
    const face = env.get('EU_DATA').cards.cards.find(c => c.title === 'Commercial Growth' && c.group === 'ADM-04');
    hud._hand = [{...face, instance:'growth', paid:true}]; hud.openCard('growth','hand');
    assert.match(body.innerHTML, /data-term="expandedTrade"/);
    assert.match(body.innerHTML, /data-term="developmentCard"/);
    const original = body.innerHTML;
    const referenceBody = {innerHTML:''};
    const referenceCard = {open:false, showModal() { this.open=true; }, close() { this.open=false; }};
    hud._els.referenceCard = referenceCard; hud._els.referenceBody = referenceBody;
    const term = {dataset:{term:'developmentCard'}, closest: selector => selector === '[data-term]' ? term : null};
    hud._click({target:term, preventDefault(){}, stopPropagation(){}});
    assert.equal(referenceCard.open,true); assert.equal(dialog.open,true); assert.equal(body.innerHTML,original);
    assert.match(referenceBody.innerHTML,/Развитие/);
    for (const action of ['Развить провинцию', 'Интегрировать область', 'Миссионеры']) assert.match(referenceBody.innerHTML, new RegExp(action));
    assert.match(referenceBody.innerHTML,/Использований: 4/);
    assert.doesNotMatch(referenceBody.innerHTML,/data-card-play|data-card-keep/);
});

test('Commercial Growth links are available in English too', () => {
    const {hud, body, env} = ui();
    env.get('EUI18n').lang = 'en';
    const face = env.get('EU_DATA').cards.cards.find(c => c.group === 'ADM-04');
    hud._hand = [{...face, instance:'growth-en', paid:true}]; hud.openCard('growth-en','hand');
    assert.match(body.innerHTML, /data-term="expandedTrade"/);
    assert.match(body.innerHTML, /data-term="developmentCard"/);
});

test('Tactical Retreat explains when the retreat decision happens instead of referencing an unexplained step', () => {
    const {hud, body, env} = ui();
    const face = env.get('EU_DATA').cards.cards.find(c => c.group === 'MIL-11');
    hud._hand = [{...face, instance:'retreat', paid:true}]; hud.openCard('retreat','hand');
    const text = body.innerHTML.replace(/<[^>]+>/g, '');
    assert.match(text, /после броска кубиков и распределения потерь и ранений/i);
    assert.match(text, /решают отступить или продолжить бой/);
    assert.match(text, /верните один отряд, потерянный в этом раунде/);
    assert.match(text, /без обычной дополнительной потери/);
    assert.doesNotMatch(text, /шаге 6 боя/);
});

test('event translations explicitly state the original rounding direction', () => {
    const {P, env} = ui();
    const cards = env.get('EU_DATA').events.cards;
    const checked = [];
    for (const card of cards) {
        const sources = [{ raw:card.text, translated:P.eventText(card) }, ...(card.options || []).map(option => ({raw:option.text, translated:P.eventOption(card.id, option).text}))];
        for (const {raw, translated} of sources) {
            const match = String(raw || '').match(/\(round(?:ed|ing)?\s+(up|down)\)/i);
            if (!match) continue;
            checked.push(card.id);
            const direction = match[1].toLowerCase() === 'up' ? 'вверх' : 'вниз';
            assert.match(translated, new RegExp('\\((?:округляя|с округлением) ' + direction + '\\)'), card.id);
        }
    }
    assert.deepEqual(checked.sort(), ['13A-1', '22A-1', '307-1', '33A-1'].sort());
});

test('gold Territory inspector offers interactive help explaining the gold marker', () => {
    const {hud, env} = ui();
    hud._els.info = {innerHTML:''};
    hud.showArea('MINAS GERAIS', [], [], {open:false, gold:true});
    assert.match(hud._els.info.innerHTML, /data-term="goldProvince"/);
    const entry=env.get('EUGlossary').get('goldProvince');
    assert.match(entry.summary[0], /месторождение золота/);
    assert.match(entry.rules[0][0], /не начисляет дукаты автоматически/);
    assert.match(entry.rules[1][0], /картах торговли золотом/);
    assert.match(entry.rules[2][0], /половину базового налогового дохода/);
    hud.showArea('AMAZONAS', [], [], {open:false, gold:false});
    assert.doesNotMatch(hud._els.info.innerHTML, /data-term="goldProvince"/);
});

test('DNPR: a placement names the realm it creates, but expansion follows this table’s actual roster', () => {
    const { P, env } = ui();
    const game = contentTable(['castile', 'france'], 'S1-04');
    const effects = { keys: ['dnpr'], colours: ['pink'] };
    const expansion = () => P.eventSecondaryHtml(effects, game.View.build(game.s, 0).scenarioLobby.dnprs.byColour);
    const option = P.eventCard('158B').options.find(o => o.key === 'A');
    assert.match(P.eventOption('158B', option).text, /жетоны Неаполя/);
    assert.match(expansion(), />Дания</);
    game.s.opts.dnprs = [{realm:'poland', colour:'pink'}];
    assert.match(expansion(), />Польша</);
    assert.doesNotMatch(expansion(), /Дания/);
    game.s.dnpr.pink = 'naples'; // Event introduced another realm of this colour.
    assert.match(expansion(), />Польша</);
    assert.match(expansion(), />Неаполь</);
    game.s.opts.dnprs = []; game.s.dnpr = {};
    assert.match(expansion(), />Нет подходящей динамической державы</);
    env.get('EUI18n').lang = 'en';
    assert.match(P.resolveEventText('158B', option.text, 'A'), /\[DNPR tokens\] of Naples/);
});

test('S2-01: Portugal and an unassigned colour are separate expansion results', () => {
    const {P} = ui(), game = contentTable(['muscovy','france'], 'S2-01');
    const html = P.eventSecondaryHtml(P.eventCard('11A-4').effects, game.View.build(game.s,0).scenarioLobby.dnprs.byColour);
    assert.match(html, /зелёный — Португалия; фиолетовый — динамическая держава не назначена/);
    assert.match(html, />Португалия<\/span>/); assert.doesNotMatch(html, /Нет державы в партии/);
});

test('DNPR: no named colour substitutes for a realm in the text of any event in RU or EN', () => {
    const { P, env } = ui();
    for (const lang of ['ru','en']) {
        env.get('EUI18n').lang = lang;
        for (const card of env.get('EU_DATA').events.cards) {
            const text = [P.eventText(card), ...card.options.map(o=>P.eventOption(card.id,o).text)].join(' ');
            assert.doesNotMatch(text, /(?:pink|green|blue|orange|розов[а-яё]*|оранжев[а-яё]*|зел[её]н[а-яё]*|сини[а-яё]*|синий)\s+\[DNPR tokens?\]/iu, card.id);
        }
    }
});

test('mission replacement window includes the realm tree and complete inspectable candidate faces', () => {
    const T = contentTable(['austria','france']); T.s.turn.phase = 'draw';
    const view = T.View.build(T.s,0), {hud,P,env} = ui();
    env.get('EUI18n').lang = 'en';
    const candidate = view.missions.candidates.find(m => m.chain.after.length && m.reward);
    assert.ok(candidate); assert.equal(P.mission(candidate).rew, candidate.reward);
    const html = hud._missionsWindowHtml(view);
    assert.match(html,/data-replacement-tree/); assert.match(html,/data-mission-flow/);
    assert.ok(html.includes(`data-preview-mission="${candidate.id}"`));
    assert.ok(html.includes(P.rich(candidate.requirement,{areaFirst:true}))); assert.ok(html.includes(P.rich(candidate.reward,{areaFirst:true})));
    assert.deepEqual(Object.keys(T.View.build(T.s,-1).missions.tree),[]);
});

test('attrition casualty decision explains its secondary source instead of unrelated primary event text', () => {
    const T = contentTable(['austria','france']);
    const card = T.get('EU_DATA').events.cards.find(c => c.effects?.keys?.includes('attrition') && c.options?.[0]?.text);
    T.s.wars = [{attacker:'austria',defender:'france'}];
    T.s.mats[1].armies = [{where:'SEINE',units:[{type:'infantry',count:2},{type:'cavalry',count:2}]}];
    T.s.contentEvent = {version:T.get('EURulesData').EVENT.SCRIPT_VERSION,source:'event',actor:0,id:card.id,option:card.options[0].key,secondaryCard:card.id,secondary:{done:[],refused:[]},
        tasks:[{who:'austria',scope:'root',step:{op:'secondarySymbol',symbol:'attrition'}}],memory:{root:{}},qseq:0,steps:[],affected:[]};
    T.get('scriptRun')(T.s);
    const pending = T.R.pendingEventView(T.s,1);
    assert.equal(pending.decision.effectSource.card,card.id); assert.equal(pending.decision.text,'Выберите потери: 1');
    const {C} = ui(); const html = C.event({eventResolution:pending,you:{seat:1},seats:T.s.seats});
    assert.match(html,/Последующий эффект: Истощение войск/); assert.match(html,/один сухопутный отряд за каждые четыре/);
    assert.doesNotMatch(C.form({text:'Выберите потери',variants:[]},'answerEvent','test'), /secondary-explanation/);
});

test('display year advances each round and age without changing the board side, including late starts', () => {
    for (const [scenario, firstAge, firstRound, startYear, perAge] of [['S2-01',1,1,1444,4],['S1-03',1,3,1492,4],['S1-05',3,1,1618,6]]) {
        const g = contentTable(['france'],scenario), read = () => g.View.build(g.s,0);
        Object.assign(g.s.turn,{age:firstAge,round:firstRound});
        const side = read().opts.startYear; let last = read().displayYear; assert.equal(last,startYear);
        for (let round=firstRound+1;round<=perAge;round++) {g.s.turn.round=round; const year=read().displayYear; assert.ok(year>last); last=year;}
        Object.assign(g.s.turn,{age:firstAge+1,round:1}); assert.ok(read().displayYear>last); assert.equal(read().opts.startYear,side);
    }
});
