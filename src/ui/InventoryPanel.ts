import { h } from './dom';
import { t } from '../i18n';
import { ITEMS, RARITY_COLOR, type ItemDef, setProgress } from '../../shared/items';
import { BAG_SLOTS, type Inventory } from '../game/Inventory';
import { WEAPONS, WEAPON_ORDER, levelScale, weaponDamage, type WeaponId } from '../../shared/weapons';
import { RECIPES, UPGRADE_MAX, canSalvage, salvageYield, upgradeCost, upgradeStats, type Cost } from '../../shared/crafting';

export interface InventoryActions {
  use(id: string): void;
  close(): void;
  click(): void;
  toast?(text: string): void;
  /** Arsenal tab (README §7.4): hero level, owned weapons, equip. */
  weapons?: { level: number; owned: WeaponId[]; active: WeaponId; equip(id: WeaponId): void };
}

const STAT_LABELS: Record<string, string> = {
  damage: 'Damage', drawSpeed: 'Draw speed', maxHealth: 'Health', stamina: 'Stamina',
  inkRegen: 'Ink regen', maxInk: 'Ink capacity', moveSpeed: 'Move speed', crowSpeed: 'Crow speed',
};

function statLines(def: ItemDef, level = 0): string[] {
  const lines: string[] = [];
  const merged: Record<string, number> = { ...(def.stats ?? {}) } as Record<string, number>;
  for (const [k, v] of Object.entries(upgradeStats(def, level))) merged[k] = (merged[k] ?? 1) * (v ?? 1);
  for (const [k, v] of Object.entries(merged)) {
    if (v === undefined || Math.abs(v - 1) < 1e-4) continue;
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

function itemCard(def: ItemDef, qty: number, selected: boolean, onClick: () => void, level = 0): HTMLElement {
  const el = h('button', { class: `item${selected ? ' selected' : ''}`, style: `--rarity:${RARITY_COLOR[def.rarity]}`, title: def.name },
    h('span', { class: 'item-icon', text: def.icon }),
    level > 0 ? h('span', { class: 'item-lvl', text: `+${level}` }) : null,
    qty > 1 ? h('span', { class: 'item-qty', text: String(qty) }) : null);
  el.addEventListener('click', onClick);
  return el;
}

/**
 * Inventory screen: equipment slots, a 30-slot bag, item details with
 * equip / use / sell, and a stats summary. Optional shop column when
 * standing at a reclaimed banner (the Scribe's merchant).
 */
export function inventoryScreen(inv: Inventory, actions: InventoryActions, shopStock: string[] | null, market?: { report: string; hint(id: string): number }): HTMLElement {
  const root = h('div', { class: 'panel wide inventory' });
  let selected: string | null = null;
  let selectedFromShop = false;
  let tab: 'bag' | 'forge' | 'craft' | 'arsenal' = 'bag';
  const costEl = (c: Cost): HTMLElement => h('div', { class: 'cost' },
    c.shards ? h('span', { class: inv.shards >= c.shards ? 'ok' : 'short', text: `${c.shards} ◆` }) : null,
    ...Object.entries(c.mats).map(([id, n]) => h('span', { class: inv.count(id) >= n ? 'ok' : 'short', title: ITEMS[id]?.name ?? id, text: `${ITEMS[id]?.icon ?? ''} ${inv.count(id)}/${n}` })));
  const tabs = (): HTMLElement => h('div', { class: 'chips inv-tabs' },
    ...([['bag', 'Bag'], ['arsenal', 'Arsenal'], ['forge', 'Forge'], ['craft', 'Crafting']] as const).filter(([id]) => id !== 'arsenal' || actions.weapons).map(([id, label]) =>
      h('button', { class: `btn chip${tab === id ? ' on' : ''}`, onclick: () => { actions.click(); tab = id; render(); } }, label)));
  const mats = (): HTMLElement => h('div', { class: 'mats' }, ...Object.values(ITEMS).filter((d) => d.slot === 'material').map((d) =>
    h('span', { title: d.description, text: `${d.icon} ${d.name} ×${inv.count(d.id)}` })));
  const forge = (): HTMLElement => h('div', { class: 'forge' },
    h('p', { class: 'lead small', text: 'Upgrade equipped gear to +5. Bows hit harder, quivers hold and refill more ink, charms amplify their bonuses.' }),
    ...(['bow', 'quiver', 'charm'] as const).map((slot) => {
      const id = inv.equipped[slot];
      const def = id ? ITEMS[id] : undefined;
      if (!def) return h('div', { class: 'forge-row muted', text: `No ${slot} equipped` });
      const lvl = inv.level(def.id);
      const next = lvl < UPGRADE_MAX ? upgradeCost(def, lvl + 1) : null;
      return h('div', { class: 'forge-row', style: `--rarity:${RARITY_COLOR[def.rarity]}` },
        itemCard(def, 1, false, () => undefined, lvl),
        h('div', { class: 'forge-info' },
          h('b', { text: `${def.name}${lvl ? ` +${lvl}` : ''}` }),
          h('small', { text: statLines(def, lvl).join(' · ') || 'No bonuses yet' }),
          next ? h('small', { class: 'forge-next', text: `Next: ${statLines(def, lvl + 1).join(' · ')}` }) : h('small', { text: 'Fully upgraded' })),
        next ? h('div', { class: 'forge-act' }, costEl(next),
          h('button', { class: `btn chip${inv.canAfford(next) ? '' : ' disabled'}`, onclick: () => { actions.click(); const why = inv.upgrade(def.id); if (why) actions.toast?.(why); render(); } }, `Upgrade to +${lvl + 1}`)) : null);
    }),
    h('h3', { text: 'Materials' }), mats(),
    h('p', { class: 'small', text: 'Materials drop from banished Yakshas (masks, brutes and Wardens drop the rare ones) and from ink reactions. Salvage spare gear in the bag for more.' }));
  const craft = (): HTMLElement => h('div', { class: 'craft' },
    ...RECIPES.map((r) => {
      const def = ITEMS[r.out];
      return h('div', { class: 'forge-row', style: `--rarity:${RARITY_COLOR[def.rarity]}` },
        itemCard(def, r.qty, false, () => undefined),
        h('div', { class: 'forge-info' }, h('b', { text: `${def.name}${r.qty > 1 ? ` ×${r.qty}` : ''}` }), h('small', { text: statLines(def).join(' · ') || def.description })),
        h('div', { class: 'forge-act' }, costEl(r.cost),
          h('button', { class: `btn chip${inv.canAfford(r.cost) ? '' : ' disabled'}`, onclick: () => { actions.click(); const why = inv.craft(r.id); if (why) actions.toast?.(why); else actions.toast?.(`Crafted ${def.icon} ${def.name}`); render(); } }, 'Craft')));
    }),
    h('h3', { text: 'Materials' }), mats());
  const arsenal = (): HTMLElement => {
    const w = actions.weapons!;
    return h('div', { class: 'arsenal' }, ...WEAPON_ORDER.map((id) => {
      const d = WEAPONS[id];
      const owned = w.owned.includes(id);
      const best = d.combo.length ? Math.max(...d.combo.map((s) => weaponDamage({ weapon: id, swing: s, level: w.level, crit: false }))) : 0;
      const heavy = d.heavy ? weaponDamage({ weapon: id, swing: d.heavy, level: w.level, crit: false }) : 0;
      const stats = d.kind === 'bow' ? 'Ink arrows · headshots ×2.5 · perfect ×1.75'
        : `Hit ${best}${heavy ? ` · Heavy ${heavy}` : ''}${d.crit ? ` · +${Math.round(d.crit * 100)}% crit` : ''} · Lv ${w.level} ×${levelScale(w.level).toFixed(2)}`;
      return h('div', { class: `weapon-card${owned ? '' : ' locked'}${id === w.active ? ' on' : ''}` },
        h('span', { class: 'weapon-big', text: d.icon }),
        h('div', {}, h('b', { text: d.name }), h('p', { class: 'small', text: d.text }), h('p', { class: 'small stat', text: owned ? stats : `Unlocks at hero level ${d.level}` })),
        owned ? h('button', { class: `btn chip${id === w.active ? ' on' : ''}`, onclick: () => { actions.click(); w.equip(id); w.active = id; render(); } }, id === w.active ? 'Equipped' : 'Equip') : h('span', { class: 'small', text: '🔒' }));
    }));
  };
  const render = (): void => {
    root.innerHTML = '';
    if (tab !== 'bag') {
      root.append(
        h('div', { class: 'inv-head' }, h('h2', { text: tab === 'forge' ? 'Scribe’s Forge' : tab === 'arsenal' ? 'Arsenal' : 'Crafting' }), h('div', { class: 'shards', text: `${inv.shards} ◆ ${t('Ink Shards')}` })),
        tabs(), tab === 'forge' ? forge() : tab === 'arsenal' ? arsenal() : craft(),
        h('div', { class: 'stack row-end' }, h('button', { class: 'btn ghost', onclick: () => { actions.click(); actions.close(); } }, '‹ Back to the meadow')));
      return;
    }
    const stats = inv.stats();
    const equipSlot = (label: string, id: string | null): HTMLElement => {
      const def = id ? ITEMS[id] : undefined;
      return h('div', { class: 'equip-slot' },
        h('span', { class: 'equip-label', text: label }),
        def ? itemCard(def, 1, selected === id && !selectedFromShop, () => { actions.click(); selected = id; selectedFromShop = false; render(); }, inv.level(def.id)) : h('div', { class: 'item empty' }),
        h('span', { class: 'equip-name', text: def ? `${def.name}${inv.level(def.id) ? ` +${inv.level(def.id)}` : ''}` : '—' }));
    };
    const cells: HTMLElement[] = [];
    for (let i = 0; i < BAG_SLOTS; i++) {
      const s = inv.bag[i];
      const def = s ? ITEMS[s.id] : undefined;
      cells.push(def ? itemCard(def, s.qty, selected === s.id && !selectedFromShop, () => { actions.click(); selected = s.id; selectedFromShop = false; render(); }, inv.level(def.id)) : h('div', { class: 'item empty' }));
    }
    const sel = selected ? ITEMS[selected] : undefined;
    const buttons: HTMLElement[] = [];
    if (sel && !selectedFromShop) {
      const owned = inv.count(sel.id) > 0;
      if (owned && (sel.slot === 'bow' || sel.slot === 'quiver' || sel.slot === 'charm')) {
        buttons.push(h('button', { class: 'btn chip', onclick: () => { actions.click(); inv.equip(sel.id); render(); } }, 'Equip'));
      }
      if (owned && sel.use) buttons.push(h('button', { class: 'btn chip', onclick: () => { actions.click(); actions.use(sel.id); render(); } }, 'Use'));
      if (owned) {
        // The living economy (F37): what this merchant pays today, and whether that is a good price.
        const k = market?.hint(sel.id) ?? 1;
        const tag = k >= 1.15 ? ' ▲' : k <= 0.85 ? ' ▼' : '';
        buttons.push(h('button', { class: 'btn chip', title: market ? `×${k.toFixed(2)} of the usual price here today` : '', onclick: () => { actions.click(); inv.sell(sel.id); if (inv.count(sel.id) === 0) selected = null; render(); } }, `Sell (${inv.sellPriceOf(sel.id)} ◆${tag})`));
      }
      if (owned && canSalvage(sel)) {
        const y = Object.entries(salvageYield(sel)).map(([m, n]) => `${n}${ITEMS[m]?.icon ?? ''}`).join(' ');
        buttons.push(h('button', { class: 'btn chip', onclick: () => { actions.click(); inv.salvage(sel.id); if (inv.count(sel.id) === 0) selected = null; render(); } }, `Salvage (${y})`));
      }
      if (sel.slot === 'charm' && inv.equipped.charm === sel.id && !owned) {
        buttons.push(h('button', { class: 'btn chip', onclick: () => { actions.click(); inv.unequipCharm(); render(); } }, 'Unequip'));
      }
    } else if (sel && selectedFromShop) {
      buttons.push(h('button', { class: 'btn chip', onclick: () => { actions.click(); inv.buy(sel.id); render(); } }, `Buy (${inv.buyPriceOf(sel.id)} ◆)`));
    }
    const detail = sel
      ? h('div', { class: 'item-detail', style: `--rarity:${RARITY_COLOR[sel.rarity]}` },
        h('div', { class: 'detail-head' }, h('span', { class: 'detail-icon', text: sel.icon }), h('div', {},
          h('div', { class: 'detail-name', text: `${sel.name}${inv.level(sel.id) ? ` +${inv.level(sel.id)}` : ''}` }),
          h('div', { class: 'detail-rarity', text: `${sel.rarity} ${sel.slot}` }))),
        h('p', { text: sel.description }),
        ...statLines(sel, inv.level(sel.id)).map((l) => h('div', { class: 'detail-stat', text: l })),
        h('div', { class: 'chips' }, ...buttons))
      : h('div', { class: 'item-detail muted', text: 'Select an item to see its details.' });
    const summary = Object.entries(stats)
      .filter(([, v]) => v !== 1)
      .map(([k, v]) => `${STAT_LABELS[k]} ${v > 1 ? '+' : ''}${Math.round((v - 1) * 100)}%`);
    const shop = shopStock
      ? h('div', { class: 'shop' },
        h('h3', { text: 'Scribe’s Merchant' }),
        market ? h('p', { class: 'small market', text: market.report }) : null,
        h('div', { class: 'bag' }, ...shopStock.map((id) => {
          const def = ITEMS[id];
          return def ? itemCard(def, 1, selected === id && selectedFromShop, () => { actions.click(); selected = id; selectedFromShop = true; render(); }) : h('div');
        })))
      : null;
    root.append(
      h('div', { class: 'inv-head' }, h('h2', { text: shopStock ? 'Merchant & Inventory' : 'Inventory' }), h('div', { class: 'shards', text: `${inv.shards} ◆ ${t('Ink Shards')}` })),
      tabs(),
      h('div', { class: 'inv-body' },
        h('div', { class: 'inv-left' },
          h('h3', { text: 'Equipped' }),
          equipSlot('Bow', inv.equipped.bow),
          equipSlot('Quiver', inv.equipped.quiver),
          equipSlot('Charm', inv.equipped.charm),
          h('div', { class: 'stat-summary', text: summary.length ? summary.join(' · ') : 'No bonuses from gear yet.' }),
          ...setProgress([inv.equipped.bow, inv.equipped.quiver, inv.equipped.charm]).map(({ set, worn }) =>
            h('div', { class: `stat-summary set${worn === 3 ? ' full' : ''}`, text: `${set.name} ${worn}/3${worn === 3 ? ` — ${set.text}` : ''}` }))),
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
