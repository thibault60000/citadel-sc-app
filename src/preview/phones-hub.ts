// &phones=1: two paired devices. &pair=1: a code is pending.
const q = new URLSearchParams(location.search)
const at = Date.now()
const some = q.get('phones') === '1'
let code: string | null = q.get('pair') === '1' ? 'ABCD2345' : null
let state = {
  enabled: some,
  running: some,
  port: 2946,
  commands: false,
  devices: some
    ? [
        { id: 'a1', name: 'iPhone', seen: at, connected: true },
        { id: 'b2', name: 'Android (tablet)', seen: at - 86_400_000, connected: false },
      ]
    : [],
}

const layouts: Record<string, unknown> = {}

// Random dots, not a scannable code.
const QR = `<svg viewBox="0 0 29 29"><rect width="29" height="29" fill="#fff"/>${Array.from({ length: 400 }, (_, i) => `<rect x="${4 + ((i * i * 7 + i) % 21)}" y="${4 + ((i * 5 + Math.floor(i / 21)) % 21)}" width="${i % 3 ? 0 : 1}" height="1" fill="#060a0f"/>`).join('')}</svg>`

export function phonesIpc(cmd: string, args: Record<string, unknown>): unknown {
  if (cmd === 'phones_pair') code = 'ABCD2345'
  if (cmd === 'phones_pair_stop') code = null
  if (cmd === 'phones_set') state = { ...state, enabled: args.enabled === true, commands: args.commands === true }
  if (cmd === 'phone_remove') state = { ...state, devices: state.devices.filter((d) => d.id !== args.id) }
  if (cmd === 'phone_rename') state = { ...state, devices: state.devices.map((d) => (d.id === args.id ? { ...d, name: String(args.name) } : d)) }
  if (cmd === 'phone_pages') return { id: args.id, layout: layouts[String(args.id)] ?? null, tall: { w: 378, h: 595 }, wide: null }
  if (cmd === 'phone_put_pages') {
    layouts[String(args.id)] = args.layout
    return null
  }
  return {
    ...state,
    addresses: ['192.168.1.20', '172.20.1.1'].map((ip) => ({ ip, qr: code ? QR : null })),
    code,
    until: code ? at + 600_000 : null,
    error: null,
  }
}
