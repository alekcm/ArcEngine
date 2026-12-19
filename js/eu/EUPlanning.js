// Private, local draft only. This module never talks to the authority.
const EUPlanning = {
    specs: {
        move: ['Марш армии', ['from', 'to']], recruit: ['Набор войск', ['where', 'type', 'count']],
        siege: ['Осада', ['where']], naval: ['Морская активация', ['toSea']],
        influence: ['Разместить влияние', ['area', 'count']], fabricateClaims: ['Создать претензию', ['area', 'count']],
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
    allowedCustom: new Set(['move','recruit','siege','naval','influence','fabricateClaims','convertArea','coreToken','explore','colonize','research','takeEvent','playCard','appoint','fireCharacter','declareWar','warOnNpr','trade','increaseStability','takeLoan','repayLoan','pass','useDisplay','swapIdea','subjugate','diplomacy','royalMarriage','alliance','forgeAlliance','stateReligion','changeFocus','cutTies','leaveHre','rejoinHre','papalAction','cardinal','disband','retire','shiaDevelop','activatePowerStruggle','refreshManpower','scoreMission','scoreMilestone','raiseAuthority','seatCuria']),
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
    describe(kind, fields, cmd, labels = {}) {
        const lines = (this.specs[kind]?.[1] || []).filter(k => fields[k] !== '' && fields[k] != null)
            .map(k => ({ label: this.labels[k], value: labels[k] || String(fields[k]) }));
        return { title: this.specs[kind]?.[0] || 'Действие', lines, command: JSON.parse(JSON.stringify(cmd)) };
    },
};
if (typeof module !== 'undefined') module.exports = EUPlanning;
