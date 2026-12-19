// Presentation-only vocabulary adaptation for monster text shown to sorcerers.
export function monsterText(text, mage = false) {
    if (!mage || !text) return text || '';
    return String(text)
        .replaceAll('уровня щита', 'уровня энергии')
        .replaceAll('уровнем щита', 'уровнем энергии')
        .replaceAll('уровне щита', 'уровне энергии')
        .replaceAll('уровню щита', 'уровню энергии')
        .replaceAll('уровень щита', 'уровень энергии')
        .replaceAll('щита', 'энергии')
        .replaceAll('щитом', 'энергией')
        .replaceAll('щите', 'энергии')
        .replaceAll('щиту', 'энергии')
        .replaceAll('щиты', 'энергия')
        .replaceAll('щит', 'энергия');
}
