// EU uses classic browser scripts and CommonJS exports for its headless tests.
// Import their concrete types rather than losing the renderer contract to `any`.
declare const EU_ATLAS: typeof import('./js/eu/EUAtlasData');
declare const EU_LOCALE_RU: typeof import('./js/eu/EULocaleRu');
declare const EU_LOCALE_RU_CONTENT: typeof import('./js/eu/EULocaleRuEvents');
declare const EUGlossary: typeof import('./js/eu/EUGlossary');
declare const EUPresentation: typeof import('./js/eu/EUPresentation');
declare const EUMap: typeof import('./js/eu/EUMap');
declare const EUWorld3D: typeof import('./js/eu/EUWorld3D');
declare const EUContentUI: typeof import('./js/eu/EUContentUI');
declare const EUHud: typeof import('./js/eu/EUHud');
declare const EUClient: typeof import('./js/eu/EUClient');
declare const EUGame3D: typeof import('./js/eu/EUGame3D');
declare const EUPlanning: typeof import('./EUPlanning');
interface Window {
    EUGlossary: typeof EUGlossary;
    EUMap: typeof EUMap;
    EUWorld3D: typeof EUWorld3D;
    EUHud: typeof EUHud;
    EUClient: typeof EUClient;
    EUGame3D: typeof EUGame3D;
}
