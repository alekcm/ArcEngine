import { ITEMS } from '../data/cards-catalog.mjs';

/**
 * Gives an item to a player.
 */
export function addItemToPlayer(player, itemIdOrObj) {
  let item = itemIdOrObj;
  if (typeof itemIdOrObj === 'string') {
    item = ITEMS.find(i => i.id === itemIdOrObj);
  }
  if (!item) {
    // Generate fallback item
    item = {
      id: `item_${Date.now()}`,
      name: 'Походный кинжал',
      type: 'weapon',
      text: '+1 маркер в начале каждого боя'
    };
  }
  player.items.push(item);
  return item;
}

/**
 * Equips an item into the appropriate equipment slot.
 */
export function equipItem(player, itemIndex) {
  const item = player.items[itemIndex];
  if (!item) throw new Error('Предмет не найден');

  // Determine slot from text or name
  let slot = 'relic';
  const t = (item.name + ' ' + (item.text || '')).toLowerCase();
  if (t.includes('меч') || t.includes('топор') || t.includes('кинжал') || t.includes('копьё') || t.includes('лук')) slot = 'weapon';
  else if (t.includes('щит')) slot = 'shield';
  else if (t.includes('доспех') || t.includes('кольчуга') || t.includes('куртка')) slot = 'armor';
  else if (t.includes('кошка') || t.includes('пёс') || t.includes('ворон') || t.includes('лошадь') || t.includes('спутник')) slot = 'companion';

  // Unequip currently equipped item in this slot back to items
  if (player.equipped[slot]) {
    player.items.push(player.equipped[slot]);
  }

  // Remove from items and set to slot
  player.items.splice(itemIndex, 1);
  player.equipped[slot] = item;

  return { slot, item };
}

/**
 * Unequips item from slot back to inventory.
 */
export function unequipItem(player, slot) {
  const item = player.equipped[slot];
  if (!item) return null;
  player.equipped[slot] = null;
  player.items.push(item);
  return item;
}
