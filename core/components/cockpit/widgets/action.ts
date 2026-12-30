import { BLOCKED_ACTIONS, SENSITIVE_ACTIONS } from '../../../lib/telemetry'
import type { WCtx } from './types'

const TELEMETRY_ALIASES: Record<string, string[]> = {
  toggleAttachHelmet: ['toggleAttachHelmet', 'toggleEquipHelmet', 'toggle_helmet'],
  v_weapon_gimbals_state_toggle: ['v_weapon_gimbals_state_toggle', 'v_weapon_gimbal_lock_toggle'],
  v_invoke_ping: ['v_invoke_ping', 'v_scanning_trigger_ping'],
}

export async function fireCockpitAction(c: WCtx, actionId: string): Promise<{ ok: boolean; message: string }> {
  if (BLOCKED_ACTIONS.has(actionId)) return { ok: false, message: c.t('Action blocked') }

  // The game's own API also reaches actions that have no key bound.
  if (c.commands && c.tel && c.tel.report?.phase === 'streaming' && c.tel.catalog) {
    const names = new Set(c.tel.catalog.actions.map((a) => a.name))
    const candidates = TELEMETRY_ALIASES[actionId] ?? [actionId]
    const match = candidates.find((n) => names.has(n))
    if (match) {
      const act = c.tel.catalog.actions.find((a) => a.name === match)
      const out = await c.tel.trigger(match, {
        confirmed: SENSITIVE_ACTIONS.has(match),
        holdMs: act?.holdable ? 500 : undefined,
      })
      if (out.ok) return { ok: true, message: c.t('Command sent') }
      // A sensitive action the player disabled must not go through the keyboard instead.
      if (out.status === 'SENSITIVE_DISABLED') {
        return { ok: false, message: c.t('Enable sensitive commands in Settings') }
      }
    }
  }

  if (c.host.pressKey) {
    const out = await c.host.pressKey(actionId)
    return { ...out, message: c.t(out.message) }
  }
  return { ok: false, message: c.t('Enable commands or keybinds in Settings') }
}
