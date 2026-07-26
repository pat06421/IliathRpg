import type { GameState } from '../game/GameState';
import type { CommandResult } from '../game/GameState';
import { ok } from './result';

export function handleTake(game: GameState, arg: string): CommandResult {
  if (!arg) return ok('Take what?');
  const inst = game.findGroundItem(arg);
  if (!inst) return ok(`You don't see '${arg}' here.`);
  game.place.itemUids = game.place.itemUids.filter((u) => u !== inst.uid);
  game.player.inventory.push(inst);
  const def = game.resolveItem(inst);
  return ok(`You take the ${def?.name ?? inst.defId}.`);
}

export function handleDrop(game: GameState, arg: string): CommandResult {
  if (!arg) return ok('Drop what?');
  const inst = game.findInventoryItem(arg);
  if (!inst) return ok(`You aren't carrying '${arg}'.`);
  game.clearEquipmentUid(inst.uid);
  game.player.inventory = game.player.inventory.filter((i) => i.uid !== inst.uid);
  game.place.itemUids.push(inst.uid);
  const def = game.resolveItem(inst);
  return ok(`You drop the ${def?.name ?? inst.defId}.`);
}

export function handleInventory(game: GameState): CommandResult {
  if (!game.player.inventory.length) return ok(`Gold: ${game.player.gold}. Inventory empty.`);
  const lines = [`Gold: ${game.player.gold}. You carry:`];
  for (const inst of game.player.inventory) {
    const def = game.resolveItem(inst);
    const mark =
      inst.uid === game.player.equippedWeaponUid || inst.uid === game.player.equippedArmorUid
        ? ' (equipped)'
        : '';
    lines.push(`  - ${def?.name ?? inst.defId}${mark}`);
  }
  return ok(lines);
}

export function handleEquip(game: GameState, arg: string): CommandResult {
  if (!arg) return ok('Equip what? A weapon or armor from your pack.');
  const inst = game.findInventoryItem(arg);
  if (!inst) return ok(`You aren't carrying '${arg}'.`);
  const result = game.equipItem(inst.uid);
  if (!result.ok) return ok(result.reason);
  const def = game.resolveItem(inst);
  const name = def?.name ?? inst.defId;
  if (result.previousUid && result.previousUid !== inst.uid) {
    const prev = game.player.inventory.find((i) => i.uid === result.previousUid);
    const prevName = prev ? game.resolveItem(prev)?.name ?? prev.defId : 'something';
    return ok(`You equip the ${name}, putting away the ${prevName}.`);
  }
  if (result.previousUid === inst.uid) {
    return ok(`The ${name} is already equipped.`);
  }
  return ok(`You equip the ${name}.`);
}

export function handleUnequip(game: GameState, arg: string): CommandResult {
  if (!arg) return ok('Unequip what? weapon, armor, or an item name.');
  const q = arg.toLowerCase().trim();
  let slot: 'weapon' | 'armor' | null = null;
  if (q === 'weapon' || q === 'wpn') slot = 'weapon';
  else if (q === 'armor' || q === 'armour') slot = 'armor';
  else {
    const inst = game.findInventoryItem(arg);
    if (!inst) return ok(`You aren't carrying '${arg}'.`);
    if (inst.uid === game.player.equippedWeaponUid) slot = 'weapon';
    else if (inst.uid === game.player.equippedArmorUid) slot = 'armor';
    else return ok(`The ${game.resolveItem(inst)?.name ?? inst.defId} is not equipped.`);
  }
  const removed = game.unequipSlot(slot);
  if (!removed) {
    return ok(slot === 'weapon' ? 'You have no weapon equipped.' : 'You have no armor equipped.');
  }
  const name = game.resolveItem(removed)?.name ?? removed.defId;
  return ok(`You unequip the ${name}.`);
}

export function handleExamine(game: GameState, arg: string): CommandResult {
  if (!arg) return ok(game.place.description);
  const npc = game.findNpc(arg);
  if (npc) return ok([npc.description, npc.dialogue.greeting]);
  const ground = game.findGroundItem(arg);
  if (ground) {
    const def = game.resolveItem(ground);
    return ok(def?.description ?? 'An ordinary object.');
  }
  const inv = game.findInventoryItem(arg);
  if (inv) {
    const def = game.resolveItem(inv);
    return ok(def?.description ?? 'An ordinary object.');
  }
  const found = game.findExitEntry(arg);
  if (found) {
    const dest = game.world.places[found.exit.placeId]!;
    const lock = found.exit.locked ? ' It is locked.' : '';
    return ok(`A way toward ${dest.name}.${lock} ${dest.description}`);
  }
  const chest = game.place.containers.find((c) => c.name.toLowerCase().includes(arg.toLowerCase()));
  if (chest) {
    if (chest.locked && !chest.opened) return ok(`The ${chest.name} is locked.`);
    return ok(`The ${chest.name} stands open.`);
  }
  return ok(`Nothing special about '${arg}'.`);
}

export function handleUse(game: GameState, arg: string): CommandResult {
  if (!arg) return ok('Use what?');
  const inst = game.findInventoryItem(arg);
  if (!inst) return ok(`You don't have '${arg}'.`);
  const def = game.resolveItem(inst);
  if (!def || def.kind !== 'consumable' || (!def.heal && !def.maxHpBoost)) {
    return ok('You find no use for that right now.');
  }
  game.clearEquipmentUid(inst.uid);
  game.player.inventory = game.player.inventory.filter((i) => i.uid !== inst.uid);
  delete game.world.items[inst.uid];
  const before = game.player.hp;
  if (def.maxHpBoost) {
    game.player.maxHp += def.maxHpBoost;
    game.player.hp += def.maxHpBoost;
  }
  game.player.hp = Math.min(game.player.maxHp, game.player.hp + (def.heal ?? 0));
  const boost = def.maxHpBoost ? ` Max HP +${def.maxHpBoost}.` : '';
  return ok(`You use the ${def.name}. HP ${before} → ${game.player.hp}.${boost}`);
}

export function handleList(game: GameState): CommandResult {
  const npc = game.findShopkeeper();
  if (!npc?.shop?.length) return ok('No shopkeeper here is selling anything.');
  const lines = [`${npc.name}'s wares:`];
  for (const s of npc.shop) {
    if (s.qty <= 0) continue;
    const def = game.itemDef(s.defId);
    const price = game.buyPrice(s.price, s.defId);
    lines.push(`  - ${def?.name ?? s.defId} (${price} gold, x${s.qty})`);
  }
  if (lines.length === 1) return ok('Sold out.');
  lines.push(`Your gold: ${game.player.gold}. Guile adjusts prices.`);
  return ok(lines);
}

export function handleBuy(game: GameState, arg: string): CommandResult {
  if (!arg) return ok('Buy what? Try list first.');
  const npc = game.findShopkeeper();
  if (!npc?.shop?.length) return ok('No one here will sell to you.');
  const q = arg.toLowerCase();
  const stock = npc.shop.find((s) => {
    if (s.qty <= 0) return false;
    const def = game.itemDef(s.defId);
    return (
      s.defId.includes(q) ||
      def?.name.toLowerCase() === q ||
      !!def?.name.toLowerCase().includes(q)
    );
  });
  if (!stock) return ok(`They don't have '${arg}'.`);
  const price = game.buyPrice(stock.price, stock.defId);
  if (game.player.gold < price) return ok(`You need ${price} gold.`);
  game.player.gold -= price;
  stock.qty -= 1;
  const inst = game.giveItemToPlayer(stock.defId);
  const def = game.resolveItem(inst);
  return ok(`You buy ${def?.name ?? stock.defId} for ${price} gold.`);
}

export function handleSell(game: GameState, arg: string): CommandResult {
  if (!arg) return ok('Sell what?');
  const npc = game.findShopkeeper();
  if (!npc?.shop) return ok('No one here will buy from you.');
  const inst = game.findInventoryItem(arg);
  if (!inst) return ok(`You aren't carrying '${arg}'.`);
  const def = game.resolveItem(inst);
  if (!def || def.kind === 'quest' || def.kind === 'key') {
    return ok(`They won't buy that.`);
  }
  const price = game.sellPrice(def.value);
  game.clearEquipmentUid(inst.uid);
  game.player.inventory = game.player.inventory.filter((i) => i.uid !== inst.uid);
  delete game.world.items[inst.uid];
  game.player.gold += price;
  const existing = npc.shop.find((s) => s.defId === def.id);
  if (existing) existing.qty += 1;
  else npc.shop.push({ defId: def.id, price: def.value, qty: 1 });
  return ok(`You sell the ${def.name} for ${price} gold.`);
}
