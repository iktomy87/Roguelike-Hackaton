import type { DotStatusDef, SlowStatusDef, StatusEffectDef } from './types';

/**
 * Estados temporales sobre una entidad (enemigo o jugador). Lógica pura:
 * el tiempo avanza solo con `tickStatuses(tracker, deltaMs)`, así que es
 * determinista y testeable sin reloj.
 */

interface ActiveBase {
  remainingMs: number;
}

interface ActiveDot extends ActiveBase {
  def: DotStatusDef;
  stacks: number;
  /** Tiempo acumulado hacia el próximo tick. */
  tickElapsedMs: number;
}

interface ActiveSlow extends ActiveBase {
  def: SlowStatusDef;
  freezeRemainingMs: number;
}

export type ActiveStatus = ActiveDot | ActiveSlow;

export interface StatusTracker {
  active: ActiveStatus[];
}

export interface ApplyStatusOptions {
  /** Escala la duración (resistencias: 0.5 = mitad de tiempo). */
  durationScale?: number;
  /** false: ignora la inmovilización total (jefes). */
  allowFreeze?: boolean;
}

export type ApplyStatusResult = 'applied' | 'refreshed' | 'stacked' | 'ignored';

export interface StatusTickResult {
  /** Daño total por DoT durante este avance. */
  damage: number;
  ticks: { id: string; damage: number }[];
  expired: string[];
}

export function createStatusTracker(): StatusTracker {
  return { active: [] };
}

export function applyStatus(
  tracker: StatusTracker,
  def: StatusEffectDef,
  options: ApplyStatusOptions = {},
): ApplyStatusResult {
  const scale = options.durationScale ?? 1;
  const durationMs = def.durationMs * scale;
  if (durationMs <= 0) {
    return 'ignored';
  }

  const existing = tracker.active.find((status) => status.def.id === def.id);

  if (def.kind === 'dot') {
    if (existing && existing.def.kind === 'dot') {
      const max = def.maxStacks ?? 1;
      const stacked = (existing as ActiveDot).stacks < max;
      const dot = existing as ActiveDot;
      dot.def = def;
      dot.stacks = Math.min(max, dot.stacks + 1);
      dot.remainingMs = durationMs;
      return stacked ? 'stacked' : 'refreshed';
    }
    tracker.active.push({
      def,
      stacks: 1,
      remainingMs: durationMs,
      tickElapsedMs: 0,
    });
    return 'applied';
  }

  const freezeMs =
    options.allowFreeze === false ? 0 : Math.min(def.freezeMs ?? 0, durationMs);
  if (existing && existing.def.kind === 'slow') {
    const slow = existing as ActiveSlow;
    slow.def = def;
    slow.remainingMs = Math.max(slow.remainingMs, durationMs);
    // No se vuelve a congelar mientras el estado siga activo: evita el
    // "stun-lock" de congelar a cada golpe.
    return 'refreshed';
  }
  tracker.active.push({ def, remainingMs: durationMs, freezeRemainingMs: freezeMs });
  return 'applied';
}

export function hasStatus(tracker: StatusTracker, id: string): boolean {
  return tracker.active.some((status) => status.def.id === id);
}

export function clearStatuses(tracker: StatusTracker): void {
  tracker.active.length = 0;
}

export function getStatusStacks(tracker: StatusTracker, id: string): number {
  const status = tracker.active.find((entry) => entry.def.id === id);
  if (!status) {
    return 0;
  }
  return status.def.kind === 'dot' ? (status as ActiveDot).stacks : 1;
}

/** Avanza el tiempo. Aplica ticks de DoT y expira lo vencido. */
export function tickStatuses(
  tracker: StatusTracker,
  deltaMs: number,
): StatusTickResult {
  const result: StatusTickResult = { damage: 0, ticks: [], expired: [] };
  if (deltaMs <= 0) {
    return result;
  }

  for (const status of tracker.active) {
    const consumed = Math.min(deltaMs, status.remainingMs);

    if (status.def.kind === 'dot') {
      const dot = status as ActiveDot;
      dot.tickElapsedMs += consumed;
      while (dot.tickElapsedMs >= dot.def.tickMs - 1e-6) {
        dot.tickElapsedMs -= dot.def.tickMs;
        const damage = dot.def.damagePerTick * dot.stacks;
        result.damage += damage;
        result.ticks.push({ id: dot.def.id, damage });
      }
    } else {
      const slow = status as ActiveSlow;
      slow.freezeRemainingMs = Math.max(0, slow.freezeRemainingMs - consumed);
    }

    status.remainingMs -= consumed;
  }

  tracker.active = tracker.active.filter((status) => {
    if (status.remainingMs > 1e-6) {
      return true;
    }
    result.expired.push(status.def.id);
    return false;
  });

  return result;
}

/** Inmovilizada por una congelación breve. */
export function isImmobilized(tracker: StatusTracker): boolean {
  return tracker.active.some(
    (status) =>
      status.def.kind === 'slow' &&
      (status as ActiveSlow).freezeRemainingMs > 0,
  );
}

/** Multiplicador de movimiento: el efecto más fuerte manda, sin acumularse. */
export function getMoveMultiplier(tracker: StatusTracker): number {
  if (isImmobilized(tracker)) {
    return 0;
  }
  let multiplier = 1;
  for (const status of tracker.active) {
    if (status.def.kind === 'slow') {
      multiplier = Math.min(multiplier, status.def.moveMultiplier);
    }
  }
  return multiplier;
}

export function getAttackSpeedMultiplier(tracker: StatusTracker): number {
  if (isImmobilized(tracker)) {
    return 0;
  }
  let multiplier = 1;
  for (const status of tracker.active) {
    if (status.def.kind === 'slow') {
      multiplier = Math.min(multiplier, status.def.attackMultiplier);
    }
  }
  return multiplier;
}

/** Tinte sugerido para pintar al enemigo (el último estado con tinte). */
export function getStatusTint(tracker: StatusTracker): number | undefined {
  for (let i = tracker.active.length - 1; i >= 0; i--) {
    const tint = tracker.active[i]!.def.tint;
    if (tint !== undefined) {
      return tint;
    }
  }
  return undefined;
}
