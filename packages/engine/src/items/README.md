# Módulo de ítems

Datos en JSON + lógica pura (sin Phaser, sin reloj). El cliente solo llama a estas funciones.

```
data/items.json        ← definiciones (31 ítems). Se edita sin tocar código.
items/types.ts         ← modelo: ConsumableDef | RelicDef | WeaponDef, StatModifier, StatusEffectDef
items/catalog.ts       ← ITEM_CATALOG, getWeapon/getRelic/getConsumable, validateItemCatalog
items/status.ts        ← StatusTracker: burn / poison (DoT) y freeze / chill (slow) sobre cualquier entidad
items/player.ts        ← PlayerCharacter: stats efectivas, reliquias, consumibles, buffs, regeneración, armas
items/loot.ts          ← rollItemDrop / rollTreasure con tablas por origen (enemy, chest, boss, shop)
items/icons.ts         ← nombres de los PNG 16×16 (campo `icon`)
```

## Tres tipos de ítem

| Tipo | Qué hace | Campos clave |
|---|---|---|
| `consumable` | Se usa una vez | `tier` (snack/meal/feast/potion), `effects[]`: `heal` (plano o % de maxHp), `regen` (vida total repartida en ticks), `buff` (modificadores temporales, también penalizaciones = efecto secundario) |
| `relic` | Mejora permanente de la run | `modifiers[]`, `maxStacks`, `healOnGain` (`none`/`gained`/`full`) |
| `weapon` | Se equipa (una a la vez) | `damage`, `critChance`, `critMultiplier`, `attackCooldownMs`, `range`, `statusChance`, `statusEffect` |

## Estadísticas

`StatModifier = { stat, op: 'add' | 'percent', value }` con
`valor final = (base + Σ add) × (1 + Σ percent)`.
Stats: `maxHp`, `attackDamage`, `defense`, `critChance`, `critMultiplier`, `moveSpeed`, `attackSpeed`, `statusChance`.

- El **arma reemplaza** el daño/crítico base del personaje; las reliquias y buffs se aplican encima.
- `moveSpeed` y `attackSpeed` son multiplicadores (1 = normal). Límites: 0.4–2.5; crítico ≤ 95 %.
- `PlayerCharacter.stats` extiende `PlayerStats`, así que el registro actual del cliente sigue funcionando.
- `maxHp` con `healOnGain: 'gained'` cura lo que sube el máximo; al expirar un buff solo se recorta `hp`.

## Estados sobre enemigos

```ts
{ kind: 'dot',  id: 'burn',   durationMs: 3000, tickMs: 500, damagePerTick: 3, maxStacks: 1 }
{ kind: 'slow', id: 'freeze', durationMs: 3000, moveMultiplier: 0.5, attackMultiplier: 0.6, freezeMs: 600 }
```

- Mismo `id` → se **refresca** (y `dot` con `maxStacks` > 1 apila intensidad).
- `freeze`: inmoviliza `freezeMs` y luego solo ralentiza; no se re-congela mientras siga activo (sin stun-lock).
- `applyStatus(tracker, def, { durationScale, allowFreeze: false })` modela resistencias (jefe).
- Varios `slow` no se multiplican: manda el más fuerte.

## Contrato con el cliente

```ts
// Al crear la partida
const player = createPlayerCharacter(ITEM_CATALOG);            // espada de hierro
registry.set('playerStats', player.stats);                      // mismo objeto, se muta en el lugar

// Cada frame
const t = updateTimedEffects(player, ITEM_CATALOG, delta);      // regen + expiración de buffs

// Golpe del jugador
const hit = resolveWeaponHit(player, ITEM_CATALOG, combatRng);  // { damage, critical, status|null }
damageEnemy(enemy, hit.damage);
if (hit.status) applyStatus(enemy.statuses, hit.status, resistencia);
cooldown = getAttackCooldownMs(player, ITEM_CATALOG);           // alcance: getAttackRange(...)

// Cada frame, por enemigo
const s = tickStatuses(enemy.statuses, delta);                  // s.damage → vida del enemigo
velocidad *= getMoveMultiplier(enemy.statuses);                 // 0 si está congelado
cooldownEnemigo /= max(getAttackSpeedMultiplier(...), 0.01);    // 0 = no ataca
tinte = getStatusTint(enemy.statuses);

// Recoger / usar
acquireRelic(player, ITEM_CATALOG, id);  useConsumable(player, ITEM_CATALOG, id);  equipWeapon(player, ITEM_CATALOG, id);

// Botín (determinista con el RNG de combate / del piso)
rollItemDrop(ITEM_CATALOG, rng, { floor, source: 'enemy', ownedRelics, equippedWeaponId });
rollTreasure(ITEM_CATALOG, rng, { floor, source: 'chest', ... }, 3);
```

`PlayerLoadout` (ids y números) es JSON-serializable: sirve para guardar la run o enviarla al backend.

## Agregar un ítem

1. Añadir el objeto a `data/items.json` (el `icon` debe estar en `icons.ts`).
2. `npx vitest run src/items`: `validateItemCatalog` revisa ids, iconos, rangos y estados.
3. Un estado nuevo (p. ej. `bleed`) es solo otro `statusEffect` con un `id` distinto; un tipo de estado nuevo se agrega en `types.ts` + `status.ts`.

## Notas

- `tint` está en decimal en el JSON (`16743994` = `0xff7a3a`).
- El icono de `sword_stone` es `stone sword` (el archivo tiene un espacio): conviene renombrarlo a `stone_sword.png` y actualizar `icons.ts`/el JSON.
- Cada golpe consume exactamente 3 valores del RNG, para mantener secuencias reproducibles.
