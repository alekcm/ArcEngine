// main_eu3d.js — entry point for the 3D Europa Universalis view. Builds the
// map from the real board-book data, raises the Babylon world, wires the HUD and
// the game, then runs the frame loop. Mirrors the kit's own main.js bootstrap.
(function () {
    function setProgress(p) {
        const b = /** @type {HTMLElement} */ (document.querySelector('#eu-loading .bar > div'));
        if (b) b.style.width = p + '%';
    }
    function bootError(t) {
        const e = document.querySelector('#eu-loading .sub');
        if (e) e.textContent = t;
    }
    function hideLoader() {
        setProgress(100);
        setTimeout(() => {
            const s = document.getElementById('eu-loading');
            if (s) s.style.display = 'none';
        }, 300);
    }

    function start() {
        if (typeof BABYLON === 'undefined') { bootError('Нет libs/babylon.js'); return; }
        if (typeof EU_DATA === 'undefined' || typeof EUGeography === 'undefined') {
            bootError('Нет данных EU (EUData.js / EUGeography.js)'); return;
        }
        const canvas = document.getElementById('world3d');

        setProgress(15);
        if (!EUWorld3D.init(canvas)) { bootError('WebGL недоступен в этом браузере'); return; }

        setProgress(45);
        const map = EUMap.build();

        setProgress(75);
        EUWorld3D.buildMap(map);

        setProgress(88);
        EUHud.init();
        EUGame3D.init({ map, world: EUWorld3D, hud: EUHud, client: EUClient });
        // Quality scaling remains automatic, but is intentionally silent so it does not interrupt play.
        EUWorld3D._onQualityChange = () => {};

        setProgress(100);
        let last = performance.now();
        EUWorld3D.engine.runRenderLoop(() => {
            const now = performance.now();
            const dt = Math.min(0.05, (now - last) / 1000);
            last = now;
            EUWorld3D.update(dt);
            EUWorld3D.renderFrame(now);
            EUWorld3D.observePerformance(now, !document.hidden);
        });
        window.addEventListener('resize', () => EUWorld3D.resize());
        hideLoader();
    }

    window.addEventListener('load', start);
})();
