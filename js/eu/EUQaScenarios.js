/* QA scenarios: one scenario per Age, for walking every Event by hand.
 *
 * Each scenario is S2-01's rules with: only the Realms that have a printed
 * setup card for that Age's board (the rest cannot be dealt a mat), every
 * Event of that Age in the Event deck (Defying Destiny cards included), no
 * per-Scenario setup cards copied from S2-01 (each Realm takes its own card
 * for the board), and two Event actions per Round.
 *
 * These scenarios are hidden from the lobby list unless the page is opened
 * with `?qa=1` (see EUHud). The rules still accept them by id.
 */
(function () {
    const data = typeof EU_DATA !== 'undefined' ? EU_DATA : null;
    if (!data || !data.scenarios || !Array.isArray(data.scenarios.scenarios)) return;
    const base = data.scenarios.scenarios.find(s => s.id === 'S2-01');
    if (!base) return;
    const cards = (data.events && data.events.cards) || [];
    // Realms that have a printed setup card on each board (checked against the engine).
    const REALMS = {
        1: ['aragon', 'austria', 'brandenburg', 'burgundy', 'byzantium', 'castile', 'denmark', 'england', 'france', 'mamluks', 'muscovy', 'netherlands', 'ottomans', 'papal-states', 'poland', 'portugal', 'sweden', 'ulm', 'venice'],
        2: ['aragon', 'austria', 'brandenburg', 'burgundy', 'byzantium', 'castile', 'denmark', 'england', 'france', 'mamluks', 'muscovy', 'netherlands', 'ottomans', 'papal-states', 'poland', 'portugal', 'sweden', 'ulm', 'venice'],
        3: ['aragon', 'austria', 'castile', 'denmark', 'england', 'france', 'mamluks', 'netherlands', 'ottomans', 'papal-states', 'portugal', 'sweden', 'venice'],
        4: ['aragon', 'austria', 'castile', 'denmark', 'england', 'france', 'mamluks', 'netherlands', 'ottomans', 'papal-states', 'portugal', 'sweden', 'venice'],
    };
    const EDITION = { 1: '1444', 2: '1444', 3: '1618', 4: '1618' };
    for (const age of [1, 2, 3, 4]) {
        const realms = REALMS[age];
        const first = cards.filter(c => Number(c.age) === age).map(c => c.id);
        data.scenarios.scenarios.push({
            ...JSON.parse(JSON.stringify(base)),
            id: 'QA-E' + age,
            title: 'QA: все события эпохи ' + age,
            qa: true,
            startAge: age,
            edition: EDITION[age],
            setups: {},
            realms: realms.slice(),
            players: realms.length,
            eventDecks: [{ age, first, second: [], optional: false }],
            rules: { ...(base.rules || {}), allowDdEvents: true, eventActions: 2 },
        });
    }
})();
