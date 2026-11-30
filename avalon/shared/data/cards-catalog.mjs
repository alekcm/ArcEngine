// Authoritative catalog for Tainted Grail: Fall of Avalon

export const LOCATIONS = {
  101: {
    id: 101,
    name: 'Деревня Куанахт',
    cardId: 'c_5D275F5EBE58389BF74EDF879267BC24647C1681',
    image: '/images/httpssteamusercontentaakamaihdnetugc18098861259873138725D275F5EBE58389BF74EDF879267BC24647C1681.jpg',
    n: 102, w: 103, e: 104, s: 105,
    hasMenhir: true,
    menhirDial: 8,
    hasDream: true,
    action: 'Поселение: отдых и подготовка'
  },
  102: {
    id: 102,
    name: 'Охотничья роща',
    cardId: 'c_318888494EC4917F3A28FF7BD3CE0D0F54648CB3',
    image: '/images/httpssteamusercontentaakamaihdnetugc1809886125987316407318888494EC4917F3A28FF7BD3CE0D0F54648CB3.jpg',
    s: 101, e: 106,
    action: 'Поиск еды и следопытство (+1 еда, +1 опыт, -1 энергия)'
  },
  103: {
    id: 103,
    name: 'Червивый лес',
    cardId: 'c_2F3D097E9631516AF3195C4E9F1508813806592A',
    image: '/images/httpssteamusercontentaakamaihdnetugc18098861259873562872F3D097E9631516AF3195C4E9F1508813806592A.jpg',
    e: 101, s: 107,
    action: 'Сбор лесных наростов и грибов (+1 еда)'
  },
  104: {
    id: 104,
    name: 'Курганы предтеч',
    cardId: 'c_4E81B94588147A6FBF850D9AF79B424FC067F96C',
    image: '/images/httpssteamusercontentaakamaihdnetugc18098861259873974774E81B94588147A6FBF850D9AF79B424FC067F96C.jpg',
    w: 101, n: 106,
    action: 'Торговля с добытчиками: потратьте 1 еду, получите 1 золото'
  },
  105: {
    id: 105,
    name: 'Брошенные мечи',
    cardId: 'c_1C22024C62C0537E956DBE59B5352D4CCCC588AA',
    image: '/images/httpssteamusercontentaakamaihdnetugc18098861259873143371C22024C62C0537E956DBE59B5352D4CCCC588AA.jpg',
    n: 101, e: 104, w: 107,
    action: 'Дом кузнеца: потратьте 1 золото, почините снаряжение'
  },
  106: {
    id: 106,
    name: 'Кровавая долина',
    cardId: 'c_DB0E5B02E702C3F48EDD09A0A548BBE7DEE44C11',
    image: '/images/httpssteamusercontentaakamaihdnetugc1809886125987233947DB0E5B02E702C3F48EDD09A0A548BBE7DEE44C11.jpg',
    s: 104, w: 102,
    hasMenhir: true,
    menhirDial: 7,
    action: 'Обыск мертвецов: получите 1 золото'
  },
  107: {
    id: 107,
    name: 'Бельмо',
    cardId: 'c_0566B21169494CE86AC3F703159BF75FFEE1EB1D',
    image: '/images/httpssteamusercontentaakamaihdnetugc18098861259873568900566B21169494CE86AC3F703159BF75FFEE1EB1D.jpg',
    n: 103, e: 105, s: 108,
    hasMenhir: true,
    menhirDial: 7,
    action: 'Поиск еды в расщелине: получите 2 еды'
  },
  108: {
    id: 108,
    name: 'Первый оплот',
    cardId: 'c_65F1C24FA4906B98F43C88847B245798BA6BA85B',
    image: '/images/httpssteamusercontentaakamaihdnetugc1809886125987323306B29081431D05E4B04D34A6F53A0F958DB30A421A.jpg',
    n: 107, e: 109,
    action: 'Дозор у старых укреплений'
  },
  109: {
    id: 109,
    name: 'Фаршир',
    cardId: 'c_65F1C24FA4906B98F43C88847B245798BA6BA85B',
    image: '/images/httpssteamusercontentaakamaihdnetugc1809886125987323306B29081431D05E4B04D34A6F53A0F958DB30A421A.jpg',
    w: 108,
    action: 'Городские ярмарки: торговля и наём'
  },
  117: {
    id: 117,
    name: 'Ступени титанов',
    cardId: 'c_256D43FF064986EE620773FF26C851D3829FF02C',
    image: '/images/httpssteamusercontentaakamaihdnetugc1809886125987398762256D43FF064986EE620773FF26C851D3829FF02C.jpg',
    action: 'Восхождение на утёс гигантов'
  },
  120: {
    id: 120,
    name: 'Упавший дольмен',
    cardId: 'c_58884791E2836C806F954CBE2E9E7D90B177D0B6',
    image: '/images/httpssteamusercontentaakamaihdnetugc180988612598735769758884791E2836C806F954CBE2E9E7D90B177D0B6.jpg',
    action: 'Помощь беженцам: отдайте 1 еду, получите 1 славу'
  },
  121: {
    id: 121,
    name: 'Погибший Куанахт',
    cardId: 'c_77CBF1D3BC355B03374936C0F28FAC9CBD3572CC',
    image: '/images/httpssteamusercontentaakamaihdnetugc180988612598731847077CBF1D3BC355B03374936C0F28FAC9CBD3572CC.jpg',
    action: 'Пепелище деревни: поиск уцелевших'
  },
  122: {
    id: 122,
    name: 'Высохшее озеро',
    cardId: 'c_4185EC3641DE49ED0732FF0AA7BF1A4426685D7C',
    image: '/images/httpssteamusercontentaakamaihdnetugc18098861259873584914185EC3641DE49ED0732FF0AA7BF1A4426685D7C.jpg',
    action: 'Отдых у впадины: получите 1 еду'
  },
  123: {
    id: 123,
    name: 'Утонувшие курганы',
    cardId: 'c_CCCAFF9A73988BB8F1752DA045B877B9822FFD65',
    image: '/images/httpssteamusercontentaakamaihdnetugc1809886125987400168CCCAFF9A73988BB8F1752DA045B877B9822FFD65.jpg',
    action: 'Исследование затопленных гробниц'
  },
  131: {
    id: 131,
    name: 'Тимберуолл',
    cardId: 'c_3965906435D4C85B3E446F89C9629253AAB219FC',
    image: '/images/httpssteamusercontentaakamaihdnetugc1809886125987323306B29081431D05E4B04D34A6F53A0F958DB30A421A.jpg',
    action: 'Осаждённая цитадель: аудиенция'
  },
  137: {
    id: 137,
    name: 'Павший Тимберуолл',
    cardId: 'c_69D1EC41D9023BD507B889C33ADE99B98E08D13B',
    image: '/images/httpssteamusercontentaakamaihdnetugc180988612598735951969D1EC41D9023BD507B889C33ADE99B98E08D13B.jpg',
    action: 'Дымящиеся руины замка'
  },
  140: {
    id: 140,
    name: 'Тёмная топь',
    cardId: 'c_855477DC5A3F202E873AAC00B0EBD1CDAC557C33',
    image: '/images/httpssteamusercontentaakamaihdnetugc1809886125987400747F09D1B13347820B1A64327BF3CBBD649736BC30E.jpg',
    action: 'Трясина: поиск обходных троп'
  },
  142: {
    id: 142,
    name: 'Кроткий лик',
    cardId: 'c_F09D1B13347820B1A64327BF3CBBD649736BC30E',
    image: '/images/httpssteamusercontentaakamaihdnetugc1809886125987400747F09D1B13347820B1A64327BF3CBBD649736BC30E.jpg',
    action: 'Древний каменный лик предтеч'
  },
  147: {
    id: 147,
    name: 'Пустой двор',
    cardId: 'c_FF797625D6D22942AABFEA0E0184F364AC50BC97',
    image: '/images/httpssteamusercontentaakamaihdnetugc1809886125987402630FF797625D6D22942AABFEA0E0184F364AC50BC97.jpg',
    action: 'Заброшенный постоялый двор'
  },
  150: {
    id: 150,
    name: 'Долина Стражей',
    cardId: 'c_E9E3DCB74BCA301E2E725F4B903AEB389094367E',
    image: '/images/httpssteamusercontentaakamaihdnetugc1809886125987400747F09D1B13347820B1A64327BF3CBBD649736BC30E.jpg',
    action: 'Дозорные монолиты'
  },
  152: {
    id: 152,
    name: 'Полпуть',
    cardId: 'c_B29081431D05E4B04D34A6F53A0F958DB30A421A',
    image: '/images/httpssteamusercontentaakamaihdnetugc1809886125987323306B29081431D05E4B04D34A6F53A0F958DB30A421A.jpg',
    action: 'Перекрёсток четырёх дорог: сбор слухов'
  },
  154: {
    id: 154,
    name: 'Город на краю света',
    cardId: 'c_0DD24BA5969FA35484FC2F9CED7F9B35905D6EC7',
    image: '/images/httpssteamusercontentaakamaihdnetugc1809886125987400747F09D1B13347820B1A64327BF3CBBD649736BC30E.jpg',
    action: 'Портовый рынок'
  },
  156: {
    id: 156,
    name: 'Шепчущий лес',
    cardId: 'c_BFF82DC1B177DD2485F69AEA931D555359DB00ED',
    image: '/images/httpssteamusercontentaakamaihdnetugc1809886125987362964BFF82DC1B177DD2485F69AEA931D555359DB00ED.jpg',
    action: 'Чащоба духов'
  },
  170: {
    id: 170,
    name: 'Город на краю света',
    cardId: 'c_3F1E42B21EF67ACB48432765DF7E033071F8D46D',
    image: '/images/httpssteamusercontentaakamaihdnetugc1809886125987400747F09D1B13347820B1A64327BF3CBBD649736BC30E.jpg',
    action: 'Скальные верфи'
  },
  180: {
    id: 180,
    name: 'Аванпост Оррина',
    cardId: 'c_B2A010C016453628E8F0A93FA74EA80FE2099409',
    image: '/images/httpssteamusercontentaakamaihdnetugc1809886125987405221B2A010C016453628E8F0A93FA74EA80FE2099409.jpg',
    action: 'Тайное убежище мастера менгиров'
  },
  185: {
    id: 185,
    name: 'Сердце Туатана',
    cardId: 'c_3FA06C5B5669692982AFCAD0CA5ABC10F97D1E84',
    image: '/images/httpssteamusercontentaakamaihdnetugc1809886125987400747F09D1B13347820B1A64327BF3CBBD649736BC30E.jpg',
    action: 'Проход в первозданное искаженье'
  },
  195: {
    id: 195,
    name: 'Осаждённый Камелот',
    cardId: 'c_341C932AEB7182D8C4685FF02C1B291ACEFD8DFD',
    image: '/images/httpssteamusercontentaakamaihdnetugc1809886125987325218341C932AEB7182D8C4685FF02C1B291ACEFD8DFD.jpg',
    action: 'Главные врата столицы'
  },
  199: {
    id: 199,
    name: 'Туатан',
    cardId: 'c_D372DD7DEAD3C8C036FAB75A0946BFB30106134A',
    image: '/images/httpssteamusercontentaakamaihdnetugc1809886125987400747F09D1B13347820B1A64327BF3CBBD649736BC30E.jpg',
    action: 'Сердце древней цивилизации'
  }
};

export const CHARACTERS = {
  beor: {
    id: 'beor',
    name: 'Беор',
    title: 'Кузнец из Куанахта',
    role: 'Воин / Крафт',
    color: 'brown',
    colorCode: 'К',
    energy: 6,
    maxEnergy: 6,
    health: 11,
    terror: 0,
    traits: {
      aggression: 2,
      courage: 1,
      practicality: 1,
      empathy: 0,
      caution: 0,
      spirituality: 0
    },
    resources: { food: 3, wealth: 1, exp: 0, magic: 0, glory: 0 },
    action: {
      name: 'Ковка',
      desc: 'Возьмите 3 созидаемых предмета и выберите один. (Только в поселении.)'
    },
    flaw: {
      name: 'Гнойная рана',
      desc: 'Теряйте 1 здоровье всякий раз, становясь измождённым.'
    },
    model: '/data/3d/models/beor.obj',
    texture: '/data/3d/textures/beor.png',
    sheetFront: '/images/httpssteamusercontentaakamaihdnetugc1809886125983210092B096AFC48A6907F51DFF7BD022984E75AEF1B1EC.jpg',
    sheetBack: '/images/httpssteamusercontentaakamaihdnetugc180988612598321065136DFCCD524E8095B48E972BB45AC905D7D0A5268.jpg'
  },
  ailei: {
    id: 'ailei',
    name: 'Айлей',
    title: 'Ученица жрицы',
    role: 'Целитель / Осторожность',
    color: 'green',
    colorCode: 'З',
    energy: 7,
    maxEnergy: 7,
    health: 9,
    terror: 0,
    traits: {
      aggression: 0,
      courage: 0,
      practicality: 0,
      empathy: 1,
      caution: 2,
      spirituality: 1
    },
    resources: { food: 3, wealth: 0, exp: 0, magic: 0, glory: 1 },
    action: {
      name: 'Исцеление',
      desc: 'Восстановите 1 здоровье себе или союзнику в локации. (Только вне поселения.)'
    },
    flaw: {
      name: 'Травма',
      desc: 'Не уменьшайте ужас, отдыхая в локации без активного менгира.'
    },
    model: '/data/3d/models/ailei.obj',
    texture: '/data/3d/textures/ailei.png',
    sheetFront: '/images/httpssteamusercontentaakamaihdnetugc1809886125983248271AFC4731C5FDC9CCCFDF25A5B85B93F305F0924B5.jpg',
    sheetBack: '/images/httpssteamusercontentaakamaihdnetugc1809886125983248504C3E16407D670E98765517E560B112BACC4636447.jpg'
  },
  maggot: {
    id: 'maggot',
    name: 'Червяк',
    title: 'Изгнанный друид',
    role: 'Мистик / Магия',
    color: 'blue',
    colorCode: 'Г',
    energy: 6,
    maxEnergy: 6,
    health: 8,
    terror: 0,
    traits: {
      aggression: 0,
      courage: 0,
      practicality: 1,
      empathy: 1,
      caution: 0,
      spirituality: 2
    },
    resources: { food: 2, wealth: 0, exp: 0, magic: 2, glory: 0 },
    action: {
      name: 'Медитация',
      desc: 'Получите 1 магию. (Если у вас не более 4 магии.)'
    },
    flaw: {
      name: 'Пристрастие',
      desc: 'Во время сна подбросьте счётчик: на черепе прочтите кошмар.'
    },
    model: '/data/3d/models/maggot.obj',
    texture: '/data/3d/textures/maggot.png',
    sheetFront: '/images/httpssteamusercontentaakamaihdnetugc180988612598324573692F7EE0C7E1B9EBEDAEF5468063D5C2F18BC7F8E.jpg',
    sheetBack: '/images/httpssteamusercontentaakamaihdnetugc1809886125983245962BCA8E6AF3CCE28407FFA47C6045149C4D6CCCBC1.jpg'
  },
  arev: {
    id: 'arev',
    name: 'Арев',
    title: 'Бывший наёмник',
    role: 'Следопыт / Практик',
    color: 'gray',
    colorCode: 'С',
    energy: 7,
    maxEnergy: 7,
    health: 10,
    terror: 0,
    traits: {
      aggression: 1,
      courage: 1,
      practicality: 2,
      empathy: 0,
      caution: 1,
      spirituality: 0
    },
    resources: { food: 3, wealth: 0, exp: 0, magic: 1, glory: 0 },
    action: {
      name: 'Следопыт',
      desc: 'При переходе в новую локацию посмотрите карту встречи и верните вниз.'
    },
    flaw: {
      name: 'Тёмное прошлое',
      desc: 'Получайте на 1 ужас больше от эффектов страха, если вы один в локации.'
    },
    model: '/data/3d/models/arev.obj',
    texture: '/data/3d/textures/arev.png',
    sheetFront: '/images/httpssteamusercontentaakamaihdnetugc1809886125983210092B096AFC48A6907F51DFF7BD022984E75AEF1B1EC.jpg',
    sheetBack: '/images/httpssteamusercontentaakamaihdnetugc180988612598321065136DFCCD524E8095B48E972BB45AC905D7D0A5268.jpg'
  },
  niamh: {
    id: 'niamh',
    name: 'Ниав',
    title: 'Проводник и странница',
    role: 'Универсал / Разведчик',
    color: 'red',
    colorCode: 'К',
    energy: 7,
    maxEnergy: 7,
    health: 9,
    terror: 0,
    traits: {
      aggression: 1,
      courage: 1,
      practicality: 1,
      empathy: 1,
      caution: 1,
      spirituality: 1
    },
    resources: { food: 2, wealth: 1, exp: 0, magic: 0, glory: 1 },
    action: {
      name: 'Проводник',
      desc: 'Командное перемещение в соседнюю локацию тратит на 1 меньше энергии.'
    },
    flaw: {
      name: 'Изгой',
      desc: 'Не получает славу при взаимодействии с жителями поселений.'
    },
    model: '/data/3d/models/niamh.001.obj',
    texture: '/data/3d/textures/niamh.png',
    sheetFront: '/images/httpssteamusercontentaakamaihdnetugc1809886125983210092B096AFC48A6907F51DFF7BD022984E75AEF1B1EC.jpg',
    sheetBack: '/images/httpssteamusercontentaakamaihdnetugc180988612598321065136DFCCD524E8095B48E972BB45AC905D7D0A5268.jpg'
  }
};

export const ITEMS = [
  { id: 'item_1', name: 'Простой доспех', type: 'armor', text: 'Отмените 1 урон (нельзя снизить до 0).' },
  { id: 'item_2', name: 'Каплевидный щит', type: 'shield', text: 'Если вы разыграли не более 1 карты за активацию, добавьте 1 блок.' },
  { id: 'item_3', name: 'Кованый топор', type: 'weapon', text: '+2 маркера в бою при трате 1 энергии.' },
  { id: 'item_4', name: 'Походный кинжал', type: 'weapon', text: '+1 маркер в начале боя.' },
  { id: 'item_5', name: 'Дикая кошка', type: 'companion', text: 'Если у вас нет еды в конце дня, поймайте 1 дичь.' }
];

export const ENCOUNTERS = [
  {
    id: 'enc_1',
    name: 'Одинокий оруженосец',
    toughness: 6,
    attackTable: [
      { min: 0, max: 2, damage: 2, terror: 0, removeMarkers: 1 },
      { min: 3, max: 5, damage: 1, terror: 0, removeMarkers: 0 },
      { min: 6, max: 99, damage: 1, terror: 1, removeMarkers: 0 }
    ],
    tacticDamage: 2,
    reward: { exp: 1, food: 1, wealth: 1 }
  },
  {
    id: 'enc_2',
    name: 'Лесной волк',
    toughness: 5,
    attackTable: [
      { min: 0, max: 2, damage: 3, terror: 1, removeMarkers: 0 },
      { min: 3, max: 99, damage: 1, terror: 0, removeMarkers: 0 }
    ],
    tacticDamage: 2,
    reward: { exp: 1, food: 2 }
  },
  {
    id: 'enc_3',
    name: 'Порождение искаженья',
    toughness: 8,
    attackTable: [
      { min: 0, max: 3, damage: 3, terror: 2, removeMarkers: 1 },
      { min: 4, max: 7, damage: 2, terror: 1, removeMarkers: 0 },
      { min: 8, max: 99, damage: 1, terror: 0, removeMarkers: 0 }
    ],
    tacticDamage: 3,
    reward: { exp: 2, magic: 1 }
  }
];
