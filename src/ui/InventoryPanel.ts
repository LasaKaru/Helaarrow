import { h } from './dom';
import { ITEMS, RARITY_COLOR, type ItemDef } from '../../shared/items';
import { BAG_SLOTS, type Inventory } from '../game/Inventory';

export interface InventoryActions {
  use(id: string): void;
  close(): void;
  click(): void;
}

const STAT_LABELS: Record<string, string> = {
  damage: 'Damage', drawSpeed: 'Draw speed', maxHealth: 'Health', stamina: 'Stamina',
  inkRegen: 'Ink regen', maxInk: 'Ink capacity', moveSpeed: 'Move speed', crowSpeed: 'Crow speed',
};

function statLines(def: ItemDef): string[] {
  const lines: string[] = [];
  for (const [k, v] of Object.entries(def.stats ?? {})) {
    if (v === undefined || v === 1) continue;
    const pct = Math.round((v - 1) * 100);
    lines.push(`${pct > 0 ? '+' : ''}${pct}% ${STAT_LABELS[k] ?? k}`);
  }
  const u = def.use;
  if (u?.heal) lines.push(`Restores ${u.heal} health`);
  if (u?.ink) lines.push(`Restores ${u.ink} ink`);
  if (u?.stamina) lines.push(`Restores ${u.stamina} stamina`);
  if (u?.shield) lines.push(`${u.shield}-point shield`);
  return lines;
}

function itemCard(def: ItemDef, qty: number, selected: boolean, onClick: () => void): HTMLElement {
  const el = h('button', { class: `item${selected ? ' selected' : ''}`, style: `--rarity:${RARITY_COLOR[def.rarity]}`, title: def.name },
    h('span', { class: 'item-icon', text: def.icon }),
    qty > 1 ? h('span', { class: 'item-qty', text: String(qty) }) : null);
  el.addEventListener('click', onClick);
  return el;
}

/**
 * Inventory screen: equipment slots, a 30-slot bag, item details with
 * equip / use / sell, and a stats summary. Optional shop column when
 * standing at a reclaimed banner (the Scribe's merchant).
 */
export function inventoryScreen(inv: Inventory, actions: InventoryActions, shopStock: string[] | null): HTMLElement {
  const root = h('div', { class: 'panel wide inventory' });
  let selected: string | null = null;
  let selectedFromShop = false;
  const render = (): void => {
    root.innerHTML = '';
    const stats = inv.stats();
    const equipSlot = (label: string, id: string | null): HTMLElement => {
      const def = id ? ITEMS[id] : undefined;
      return h('div', { class: 'equip-slot' },
        h('span', { class: 'equip-label', text: label }),
        def ? itemCard(def, 1, selected === id && !selectedFromShop, () => { actions.click(); selected = id; selectedFromShop = false; render(); }) : h('div', { class: 'item empty' }),
        h('span', { class: 'equip-name', text: def?.name ?? '—' }));
    };
    const cells: HTMLElement[] = [];
    for (let i = 0; i < BAG_SLOTS; i++) {
      const s = inv.bag[i];
      const def = s ? ITEMS[s.id] : undefined;
      cells.push(def ? itemCard(def, s.qty, selected === s.id && !selectedFromShop, () => { actions.click(); selected = s.id; selectedFromShop = false; render(); }) : h('div', { class: 'item empty' }));
    }
    const sel = selected ? ITEMS[selected] : undefined;
    const buttons: HTMLElement[] = [];
    if (sel && !selectedFromShop) {
      const owned = inv.count(sel.id) > 0;
      if (owned && (sel.slot === 'bow' || sel.slot === 'quiver' || sel.slot === 'charm')) {
        buttons.push(h('button', { class: 'btn chip', onclick: () => { actions.click(); inv.equip(sel.id); render(); } }, 'Equip'));
      }
      if (owned && sel.use) buttons.push(h('button', { class: 'btn chip', onclick: () => { actions.click(); actions.use(sel.id); render(); } }, 'Use'));
      if (owned) buttons.push(h('button', { class: 'btn chip', onclick: () => { actions.click(); inv.sell(sel.id); if (inv.count(sel.id) === 0) selected = null; render(); } }, `Sell (${Math.max(1, Math.floor(sel.price / 2))} ◆)`));
      if (sel.slot === 'charm' && inv.equipped.charm === sel.id && !owned) {
        buttons.push(h('button', { class: 'btn chip', onclick: () => { actions.click(); inv.unequipCharm(); render(); } }, 'Unequip'));
      }
    } else if (sel && selectedFromShop) {
      buttons.push(h('button', { class: 'btn chip', onclick: () => { actions.click(); inv.buy(sel.id); render(); } }, `Buy (${sel.price} ◆)`));
    }
    const detail = sel
      ? h('div', { class: 'item-detail', style: `--rarity:${RARITY_COLOR[sel.rarity]}` },
        h('div', { class: 'detail-head' }, h('span', { class: 'detail-icon', text: sel.icon }), h('div', {},
          h('div', { class: 'detail-name', text: sel.name }),
          h('div', { class: 'detail-rarity', text: `${sel.rarity} ${sel.slot}` }))),
        h('p', { text: sel.description }),
        ...statLines(sel).map((l) => h('div', { class: 'detail-stat', text: l })),
        h('div', { class: 'chips' }, ...buttons))
      : h('div', { class: 'item-detail muted', text: 'Select an item to see its details.' });
    const summary = Object.entries(stats)
      .filter(([, v]) => v !== 1)
      .map(([k, v]) => `${STAT_LABELS[k]} ${v > 1 ? '+' : ''}${Math.round((v - 1) * 100)}%`);
    const shop = shopStock
      ? h('div', { class: 'shop' },
        h('h3', { text: 'Scribe’s Merchant' }),
        h('div', { class: 'bag' }, ...shopStock.map((id) => {
          const def = ITEMS[id];
          return def ? itemCard(def, 1, selected === id && selectedFromShop, () => { actions.click(); selected = id; selectedFromShop = true; render(); }) : h('div');
        })))
      : null;
    root.append(
      h('div', { class: 'inv-head' }, h('h2', { text: shopStock ? 'Merchant & Inventory' : 'Inventory' }), h('div', { class: 'shards', text: `${inv.shards} ◆ Ink Shards` })),
      h('div', { class: 'inv-body' },
        h('div', { class: 'inv-left' },
          h('h3', { text: 'Equipped' }),
          equipSlot('Bow', inv.equipped.bow),
          equipSlot('Quiver', inv.equipped.quiver),
          equipSlot('Charm', inv.equipped.charm),
          h('div', { class: 'stat-summary', text: summary.length ? summary.join(' · ') : 'No bonuses from gear yet.' })),
        h('div', { class: 'inv-mid' }, h('h3', { text: `Bag (${inv.bag.length}/${BAG_SLOTS})` }), h('div', { class: 'bag' }, ...cells)),
        h('div', { class: 'inv-right' }, detail, shop)),
      h('p', { class: 'lead small', text: 'Quick-use: 5 Kothala herb · 6 Ink vial · 7 Ceylon tea' }),
      h('div', { class: 'stack row-end' }, h('button', { class: 'btn ghost', onclick: () => { actions.click(); actions.close(); } }, '‹ Back to the meadow')),
    );
  };
  inv.onUi = render;
  render();
  return root;
}
