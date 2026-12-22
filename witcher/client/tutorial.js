// Lesson card of the tutorial mission. The text comes from shared/tutorial-lessons.mjs; the card
// lives outside the HUD so that it stays readable during battles, poker and phase III.
import { S, $, send } from './ctx.js';
import { Store } from './store.js';
import { esc } from './cards.js';
import { tutorialLesson } from '/shared/tutorial-lessons.mjs';

export function renderTutorial() {
    const root = $('tutorial');
    if (!root) return;
    const lesson = S.view ? tutorialLesson(S.view) : null;
    document.body.classList.toggle('tutorial-on', !!lesson);
    if (!lesson) { root.classList.add('hidden'); return; }
    root.classList.remove('hidden');
    root.classList.toggle('in-fight', !!S.view.fight);
    root.classList.toggle('in-poker', S.view.prompt?.ui === 'poker');
    const folded = Store.get('tutorial-folded', false);
    const key = `${lesson.step}:${lesson.title}:${S.view.prompt?.stage || ''}`;
    const previousScroll = root.dataset.lessonKey === key ? root.querySelector('.tutorial-card')?.scrollTop || 0 : 0;
    root.dataset.lessonKey = key;
    const progress = `Ход ${lesson.turn} из ${lesson.turns} · задание ${lesson.n} из ${lesson.total}`;
    root.innerHTML = folded
        ? `<button class="tutorial-tab" type="button" aria-expanded="false" title="Показать обучение">${progress} · ${esc(lesson.title)}</button>`
        : `<section class="tutorial-card" aria-live="polite">
            <header><b>${progress}</b><button type="button" class="tutorial-fold" aria-label="Свернуть обучение" aria-expanded="true">−</button></header>
            <div class="tutorial-bar"><i style="width:${Math.round(100 * (lesson.turn - 1 + (lesson.n - 1) / lesson.total) / lesson.turns)}%"></i></div>
            <h3>${esc(lesson.title)}</h3>
            ${lesson.story ? `<p class="tutorial-story">${esc(lesson.story)}</p>` : ''}
            <p class="tutorial-basis"><b>Основа</b> ${esc(lesson.basis)}</p>
            <p class="tutorial-why"><b>Зачем сейчас</b> ${esc(lesson.why)}</p>
            <p class="tutorial-task"><b>Как сделать</b> ${esc(lesson.task)}</p>
            ${lesson.action ? `<button type="button" class="tutorial-continue">${esc(lesson.button)}</button>` : ''}
            ${lesson.note ? `<p class="tutorial-note">${esc(lesson.note)}</p>` : ''}
            ${lesson.attacks ? `<details><summary>Особые атаки вампира</summary>${lesson.attacks.map(a => `<p><b>${esc(a.name)}.</b> ${esc(a.text)}</p>`).join('')}</details>` : ''}
            <button type="button" class="tutorial-more" aria-label="Прокрутить урок вниз">↓ Продолжение урока</button>
        </section>`;
    const card = root.querySelector('.tutorial-card'), more = root.querySelector('.tutorial-more');
    if (card && more) {
        card.scrollTop = previousScroll;
        const updateMore = () => { more.style.visibility = card.scrollHeight - card.clientHeight - card.scrollTop > 3 ? 'visible' : 'hidden'; };
        card.addEventListener('scroll', updateMore, { passive: true });
        more.addEventListener('click', () => card.scrollBy({ top: Math.max(120, card.clientHeight - 80), behavior: 'smooth' }));
        updateMore();
    }
    root.querySelector('.tutorial-fold, .tutorial-tab')?.addEventListener('click', () => {
        Store.set('tutorial-folded', !folded);
        renderTutorial();
    });
    root.querySelector('.tutorial-continue')?.addEventListener('click', () => send({ t: 'tutorialScene', action: lesson.action }));
}
