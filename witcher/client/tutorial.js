// In-game guided campaign UI. Story chapters are state-backed on the authoritative server.
import { S, $, send } from './ctx.js';
import { Store } from './store.js';
import { esc, eventCard, monsterCard } from './cards.js';
import { LOC } from '/shared/engine/util.mjs';

const baseLesson = (view, player) => {
    const loc = player.loc;
    if (loc === 3) return {
        title: 'Глава 1 · Возвращение с охоты',
        story: 'Ты возвращаешься в Каэр Морхен. Ламберт — сценарный спутник этой миссии, а не второй игрок за столом.',
        task: 'Цель — Хенгфорс. Сыграй карту гор и выбери Хенгфорс на карте. В стартовой руке ровно 4 настоящие карты действий; символ местности оплачивает путь.',
        note: 'Сначала движение и карты. Медитацию пока не выбирай: сперва разберись в обычном ходе.'
    };
    if (loc === 2) return {
        title: 'Глава 2 · Хенгфорс',
        story: 'По дороге ты узнаёшь о проклятии и погибшей деревне. Ламберт замечает след, но обещает объяснить его позже.',
        task: 'Выполни действие Хенгфорса и возьми 1 золото. Затем обычным движением по карте воды отправляйся в Каэр Серен.',
        note: 'След пока только отмечен в истории; механика выслеживания будет объяснена после базовых действий.'
    };
    if (loc === 1) return {
        title: 'Глава 3 · Каэр Серен',
        story: 'Каэр Серен — порт и школа. Действия совершаются в обычной фазе I.',
        task: 'Развей навык в школе: с уровня 1 повышение стоит 2 золота. Затем сядь на гарантированно стоящий здесь корабль и отплыви на Ард Скеллиг, оплатив путь картой гор.',
        note: 'Действия тренировки и плавания обрабатывает обычный движок правил.'
    };
    if (loc === 19) return {
        title: 'Глава 4 · Ард Скеллиг',
        story: 'Морской бросок и карта плавания уже разрешены. На Ард Скеллиг одно повышение навыка бесплатно.',
        task: 'Выполни бесплатное повышение. Затем вернись на Континент обычным морским перемещением: оплати путь картой местности порта (или джокером), двумя любыми картами либо одной картой и 1 золотом. Бесплатный возврат доступен только если его разрешил эффект карты. На остров можно отправиться один раз за ход.',
        note: 'Как правило, после плавания событие означает, что исследование в этот ход недоступно. Ниже миссия явно отмечает единственное сюжетное исключение.'
    };
    if (loc === 6) return {
        title: 'Глава 5 · Новиград',
        story: 'Путь с острова закончился в порту. До Новиграда нужно добраться отдельным обычным перемещением: возврат не переносит тебя в город.',
        task: 'В Новиграде сыграй в покер с горожанами и исследуй город. Сделай переброс в покерной сцене; ставку и учебное действие пропустить нельзя.',
        note: 'Затем используй следы и обычное перемещение, чтобы добраться до сюжетной деревни.'
    };
    return {
        title: 'Маршрут и механики',
        story: `Ты находишься в «${LOC[loc]?.name || 'неизвестной локации'}». Иди по обычным дорогам и правилам стоимости карт.`,
        task: 'Вернись в порт, затем отдельным ходом доберись до Новиграда. Не используй телепортации и не повторяй главы.',
        note: 'Сюжетная сцена не меняет правила движения и фаз хода.'
    };
};

function sceneContent(tut, view) {
    const p = view.players[S.you], practice = tut.practice || {};
    if (tut.chapter === 'village') return {
        title: 'Глава 6 · Погибшая деревня',
        story: 'Ты выполнил задание из Новиграда и добрался до деревни по обычной дороге. Среди погибших жителей лежит тело чародейки. Ламберт помогает вызвать её дух; тот открывает короткий разговор о том, как чародеи управляют энергией и барьером.',
        task: 'Рядом скрывается уже выставленный на поле обычный монстр. Войди в его горную локацию обычным перемещением и победи его картами боя — специальная партия за чародея не начинается.',
    };
    if (tut.chapter === 'spirit') return {
        title: 'Глава 7 · Дух чародейки',
        story: 'В погибшей деревне среди тел ты находишь чародейку. Ритуал вызывает её дух. Дух объясняет, что чародеи иначе обращаются с энергией и барьером. Пока он говорит, на деревню нападает обычный монстр — это сюжетная схватка, а не отдельная партия за чародея.',
        task: 'Сцена открылась после твоей настоящей победы над монстром. Осмотри журнал боя и продолжи расследование с Ламбертом.',
        action: 'continue', button: 'Продолжить расследование'
    };
    if (tut.chapter === 'false-lead') return {
        title: 'Глава 8 · Ложный след',
        story: 'Ламберт находит свидетеля, указывающего на низшего вампира. След кажется убедительным, но не объясняет гибель деревни. Дальнейшее расследование показывает: низший вампир лишь воспользовался хаосом.',
        task: 'Сверь слова свидетеля с жетонами следов и пройденными механиками. Затем приготовься к охоте на истинного виновника.',
        action: 'continue', button: 'Перейти к подготовке'
    };
    if (tut.chapter === 'preparation') {
        const required = ['hengforsGold', 'training', 'island', 'returned', 'novigrad', 'poker', 'cityResearch', 'villageTask', 'villageFound', 'tracking', 'monster', 'linkedCombo', 'elixir', 'bomb', 'mutagen'];
        const names = {
            hengforsGold: 'получить золото в Хенгфорсе', training: 'развить навык в Каэр Серене', island: 'отплыть на Ард Скеллиг',
            returned: 'вернуться с острова в порт', novigrad: 'отдельным обычным движением добраться до Новиграда', poker: 'сыграть в покер и обязательно перебросить кости',
            cityResearch: 'исследовать город по настоящим правилам', villageTask: 'выбрать расследование из CITY1-16', villageFound: 'выполнить задание в деревне',
            tracking: 'взять жетон следа / выслеживать', monster: 'победить обычного монстра в деревне', linkedCombo: 'разыграть связанную комбинацию',
            elixir: 'применить эликсир в бою', bomb: 'применить бомбу в бою', mutagen: 'выполнить условие мутагена в комбинации'
        };
        const list = required.map(k => `<li class="${practice[k] ? 'done' : ''}"><b>${practice[k] ? 'Готово' : 'Впереди'}</b> · ${esc(names[k])}</li>`).join('');
        const ready = required.every(k => practice[k]);
        return {
            title: 'Глава 9 · Подготовка к охоте',
            story: 'После первой победы ты получил ресурсы для отработки алхимии. Бомбы, эликсиры и мутагены впервые вводятся ближе к финалу, когда уже понятны бой и комбинации.',
            task: `<ul class="tutorial-checklist">${list}</ul>${ready ? '<p>Все учебные действия выполнены. Можно раскрыть истинного виновника.</p>' : '<p>Заверши недостающие действия в обычной игре. Финал пока закрыт.</p>'}`,
            action: ready ? 'reveal' : null,
            button: ready ? 'Раскрыть истинного виновника' : null
        };
    }
    if (tut.chapter === 'finale') return {
        title: 'Глава 10 · Высший вампир',
        story: 'Истинный виновник раскрыт: высший вампир. Это авторский легендарный противник обучающей миссии, не существующая печатная карта.',
        task: `${monsterCard('TUT-VAMPIRE', { big: true, life: 20, loc: p.loc })}<p>Победи его настоящими правилами легендарной охоты. После раскрытия он появляется в твоей локации; все дальнейшие действия и бой проходят через обычный движок.</p>`,
        note: 'Применяй отработанные связанные карты, защиту и подготовленные ресурсы.',
    };
    if (tut.chapter === 'complete' || view.stage === 'over') return {
        title: 'Миссия завершена',
        story: 'Высший вампир побеждён. Обучающая миссия завершена.',
        task: 'Посмотри итог боя и журнал, затем возвращайся в лобби.',
    };
    return null;
}

export function renderTutorial() {
    const root = $('tutorial');
    const view = S.view;
    if (!root) return;
    if (!view?.tutorial || !view.players?.[S.you]) { root.classList.add('hidden'); return; }
    root.classList.remove('hidden');
    const tut = view.tutorial;
    const scene = sceneContent(tut, view);
    const lesson = scene || baseLesson(view, view.players[S.you]);
    const folded = Store.get('tutorial-folded', false);
    const exception = !scene && view.players[S.you].loc === 19 ? `<div class="tutorial-exception"><b>Сюжетное исключение к запрету исследования после плавания</b><p>Только для этого обучающего эпизода показываем карту CITY1-16. Это окно — сценарная вставка: карта не считается сыгранной, а обычная фаза исследования в этот ход остаётся запрещённой.</p>${eventCard('CITY1-16', { small: true })}</div>` : '';
    const rawTask = typeof lesson.task === 'string' && (lesson.task.startsWith('<ul class="tutorial-checklist">') || lesson.task.startsWith('<div class="card legendbig'));
    const task = rawTask ? lesson.task : esc(lesson.task);
    root.innerHTML = folded
        ? `<button class="tutorial-tab" type="button" title="Показать обучение">Обучение · ${esc(lesson.title)}</button>`
        : `<section class="tutorial-card" aria-live="polite"><header><b>Обучающая миссия</b><button type="button" class="tutorial-fold" aria-label="Свернуть обучение">−</button></header><h3>${esc(lesson.title)}</h3><p>${esc(lesson.story)}</p><div class="tutorial-task"><b>Твоё действие:</b> ${task}</div>${lesson.note ? `<small>${esc(lesson.note)}</small>` : ''}${exception}${lesson.action ? `<button type="button" class="tutorial-continue">${esc(lesson.button)}</button>` : ''}</section>`;
    root.querySelector('.tutorial-fold, .tutorial-tab')?.addEventListener('click', () => {
        Store.set('tutorial-folded', !folded);
        renderTutorial();
    });
    root.querySelector('.tutorial-continue')?.addEventListener('click', () => send({ t: 'tutorialScene', action: lesson.action }));
}
