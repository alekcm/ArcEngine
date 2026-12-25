// Presentation-only adaptation of monster text for the reader's own player type: only the
// witcher-facing or sorcerer-facing half of a dual effect is shown (Кащей's vulnerabilities,
// Гюнтер's parenthetical), and the sorcerer's shield wording becomes energy. The legendary
// monster's own "броня" is the monster's armour — it stays for both types.
export function monsterText(text, mage = false) {
    if (!text) return '';
    let s = String(text);
    // Dual-type halves: «Эффект для чародеев. …\nЭффект для ведьмаков. …» — keep only the reader's.
    const magePart = /Эффект для чародеев\.\s*([\s\S]*?)(?=\nЭффект для ведьмаков\.|$)/.exec(s);
    const witcherPart = /Эффект для ведьмаков\.\s*([\s\S]*?)$/.exec(s);
    if (magePart && witcherPart) s = mage ? magePart[1].trim() : witcherPart[1].trim();
    else if (magePart && mage) s = magePart[1].trim();
    else if (witcherPart && !mage) s = witcherPart[1].trim();
    // The type parenthetical: the sorcerer reads the alternative as the main clause,
    // the witcher reads only the main clause.
    s = s.replace(/Игрок понижает свой уровень щита до 0 \(чародей: вместо этого ([^)]+)\)/,
        mage ? 'Игрок $1' : 'Игрок понижает свой уровень щита до 0');
    // Kashchei's aside about sorcerers: dropped for the witcher, second person for the sorcerer.
    if (!mage) s = s.replace(/ \(в том числе чародеи не могут тратить энергию на дополнительные эффекты фиолетовых карт\)/, '');
    else s = s.replace(/в том числе чародеи не могут/, 'в том числе вы не можете');
    if (!mage) return s;
    return s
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
