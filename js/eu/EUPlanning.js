// Private, local draft only. This module never talks to the authority.
const EUPlanning = {
    specs: {
        move: ['Марш армии', ['from', 'to']], recruit: ['Набор войск', ['where', 'type', 'count']],
        siege: ['Осада', ['where']], naval: ['Морская активация', ['toSea']],
        influence: ['Разложить влияние', ['area', 'count']], fabricateClaims: ['Создать претензию', ['area', 'count']],
        convertArea: ['Обратить область', ['area']], coreToken: ['Сделать область щитовой', ['area']],
        explore: ['Исследовать территорию', ['area']], colonize: ['Колонизировать территорию', ['area', 'colonists']],
        research: ['Изучить идею', ['idea']], takeEvent: ['Взять событие', ['event', 'option', 'other']],
        playCard: ['Разыграть карту из руки', ['instance']], useDisplay: ['Использовать выложенную карту', ['displayCard', 'reward', 'picks']], appoint: ['Назначить персонажа', ['character', 'as', 'whereOptional']],
        declareWar: ['Объявить войну игроку', ['realm']], warOnNpr: ['Объявить войну малой державе', ['realm']],
        royalMarriage: ['Предложить династический брак', ['realm']], alliance: ['Предложить союз', ['realm']],
        stateReligion: ['Сменить государственную религию', ['religion']], changeFocus: ['Сменить фокус', ['focus']],
        trade: ['Торговля', []], increaseStability: ['Повысить стабильность', []],
        takeLoan: ['Взять заём', []], repayLoan: ['Погасить заём', []], pass: ['Пас', []],
        custom: ['Другое действие (расширенный ввод)', ['json']],
    },
    labels: { from:'Откуда', to:'Куда', where:'Область', area:'Область или территория', type:'Тип войск', count:'Количество',
        colonists:'Использовать колонистов', idea:'Идея', event:'Событие', option:'Вариант события', instance:'Карта из вашей руки',
        character:'Персонаж из вашей руки', as:'Должность', whereOptional:'Место назначения (необязательно)', realm:'Держава', other:'Другой игрок (если требуется)', religion:'Религия', focus:'Новый фокус', displayCard:'Выложенная карта', reward:'Действие карты', picks:'Цели через запятую (если нужны)', toSea:'Море или порт', json:'Команда в формате JSON' },
    allowedCustom: new Set(['suppressUnrest','move','recruit','siege','naval','influence','fabricateClaims','convertArea','coreToken','explore','colonize','research','takeEvent','playCard','appoint','fireCharacter','declareWar','warOnNpr','trade','increaseStability','takeLoan','repayLoan','pass','useDisplay','swapIdea','subjugate','diplomacy','royalMarriage','alliance','forgeAlliance','stateReligion','changeFocus','cutTies','leaveHre','rejoinHre','papalAction','cardinal','disband','retire','shiaDevelop','activatePowerStruggle','refreshManpower','scoreMission','raiseAuthority','seatCuria']),
    build(kind, fields) {
        const spec = this.specs[kind]; if (!spec) throw Error('Выберите действие');
        if (kind === 'custom') {
            let cmd; try { cmd = JSON.parse(fields.json || ''); } catch { throw Error('Проверьте формат JSON'); }
            if (!cmd || Array.isArray(cmd) || typeof cmd !== 'object' || !this.allowedCustom.has(cmd.t)) throw Error('Укажите одно поддерживаемое действие хода');
            return cmd;
        }
        for (const key of spec[1]) if (!['option','other','whereOptional','picks'].includes(key) && !String(fields[key] ?? '').trim()) throw Error('Заполните поле «' + this.labels[key] + '»');
        const num = key => { const n = Number(fields[key]); if (!Number.isInteger(n) || n < (key === 'colonists' ? 0 : 1)) throw Error('Укажите допустимое количество'); return n; };
        if (kind === 'recruit') return { t: kind, lines: [{ where: fields.where, type: fields.type, count: num('count') }] };
        if (kind === 'move') return { t: kind, from: fields.from, to: fields.to };
        if (kind === 'naval') return { t: kind, to: fields.toSea };
        if (kind === 'appoint') return { t: kind, instance: fields.character, as: fields.as, ...(fields.whereOptional ? { where: fields.whereOptional } : {}) };
        if (kind === 'takeEvent') return { t: kind, event: fields.event, ...(fields.option ? { option: fields.option } : {}), ...(fields.other !== '' && fields.other != null ? { other: Number(fields.other) } : {}) };
        if (['influence','fabricateClaims'].includes(kind)) return { t: kind, area: fields.area, count: num('count') };
        if (kind === 'colonize') return { t: kind, area: fields.area, colonists: num('colonists') };
        if (['convertArea','coreToken','explore'].includes(kind)) return { t: kind, area: fields.area };
        if (kind === 'siege') return { t: kind, where: fields.where };
        if (kind === 'research') return { t: kind, idea: fields.idea };
        if (kind === 'playCard') return { t: kind, instance: fields.instance };
        if (kind === 'useDisplay') return { t: kind, id: fields.displayCard, reward: fields.reward,
            targets: { pick: String(fields.picks || '').split(',').map(x => x.trim()).filter(Boolean) } };
        if (['declareWar','warOnNpr','royalMarriage','alliance'].includes(kind)) return { t: kind, realm: fields.realm };
        if (kind === 'stateReligion') return { t: kind, religion: fields.religion };
        if (kind === 'changeFocus') return { t: kind, to: fields.focus };
        return { t: kind };
    },
    fromCommand(cmd, view) {
        const P = typeof EUPresentation !== 'undefined' ? EUPresentation : null;
        const desc = this.specs[cmd.t]?.[0] || ({suppressUnrest:'Подавить беспорядки',useDisplay:'Использовать выложенную карту', scoreMission:'Выполнить миссию', diplomacy:'Дипломатия'})[cmd.t] || cmd.t;
        const fieldLabels = {provinces:'Провинции',from:'Откуда',to:'Куда',where:'Где',area:'Область',realm:'Держава',idea:'Идея',event:'Событие',option:'Вариант',other:'Другой игрок', count:'Количество',colonists:'Колонисты',instance:'Карта',id:'Карта или цель',reward:'Выбор',targets:'Цели',lines:'Состав',type:'Тип',as:'Должность',via:'Маршрут',religion:'Религия',deck:'Колода', slots:'Ячейки', action:'Действие', t:'Тип действия', exhausted:'Из истощённого резерва'};
        const format = (key, value) => {
            if (value == null) return '';
            if (key === 'reward' && value === 'play') return 'Разыграть карту';
            if ((key === 't' || key === 'reward') && value === 'recruit') return 'Набор войск';
            if (key === 'instance') { const card = view?.hand?.find(c => c.instance === value); return card ? (P?.title(card.title || card.id) || card.title || card.id) : String(value); }
            if (key === 'event') { const card = view?.events?.cards?.find(c => c.id === value); return card ? (P?.title(card.title || card.id) || card.title || card.id) : String(value); }
            if (key === 'idea') { const face = Object.values(view?.ideas?.columns || {}).flat().find(i => i.id === value || i.title === value); return face ? (P?.title(face.title) || face.title) : String(value); }
            if (key === 'realm') return P?.realm(value) || String(value);
            if (['area','from','to','where','via'].includes(key)) return P?.entity(value) || String(value);
            if (Array.isArray(value)) return value.map(x => typeof x === 'object' && x ? Object.entries(x).filter(([,v])=>v!==false && v!=null).map(([k,v]) => (fieldLabels[k] || k) + ': ' + format(k,v)).join(', ') : String(x)).join('; ');
            if (typeof value === 'object') return Object.entries(value).map(([k,v]) => (fieldLabels[k] || k) + ': ' + format(k,v)).join('; ');
            return String(value);
        };
        const lines = Object.entries(cmd).filter(([k,v]) => k !== 't' && v !== undefined && v !== null && !(k === 'targets' && typeof v === 'object' && !Object.keys(v).length)).map(([k,v]) => ({label:fieldLabels[k] || k, value:format(k,v)}));
        if (cmd.t === 'playCard') {
            const card = view?.hand?.find(c => c.instance === cmd.instance), text = card && P?.cardText(card);
            if (text) lines.push({label:'Текст карты',value:Array.isArray(text) ? text.join('\n') : String(text)});
        }
        if (cmd.t === 'takeEvent' && P?.eventCard) {
            const card = P.eventCard(cmd.event), option = card?.options?.find(o => (o.key || o.choice) === cmd.option);
            const text = option ? P.eventOption(card.id,option).text : card && P.eventText(card);
            if (text) lines.push({label:'Текст события',value:String(text)});
        }
        if (cmd.t === 'research') {
            const face = Object.values(view?.ideas?.columns || {}).flat().find(i => i.id === cmd.idea || i.title === cmd.idea);
            if (face?.text) lines.push({label:'Эффект идеи',value:P?.idea(face).text || face.text});
        }
        return {title:desc, lines, command:JSON.parse(JSON.stringify(cmd))};
    },
    describe(kind, fields, cmd, labels = {}) {
        const lines = (this.specs[kind]?.[1] || []).filter(k => fields[k] !== '' && fields[k] != null)
            .map(k => ({ label: this.labels[k], value: labels[k] || String(fields[k]) }));
        return { title: this.specs[kind]?.[0] || 'Действие', lines, command: JSON.parse(JSON.stringify(cmd)) };
    },
};
if (typeof module !== 'undefined') module.exports = EUPlanning;
