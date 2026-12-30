import { useState } from 'react'
import { Glyph } from '@core/components/cockpit/glyphs'
import type { Channel } from '../api'
import { Age, Figure, Panel, Reading, Step, type Fmt } from '../instruments'
import { useSettings } from '../store'
import type { Diagnosis, Phase, Telemetry } from '../telemetry'
import { Icon, type T } from '../ui'
import { connectionSteps } from './connectionSteps'
import { SchemaPanel } from './SchemaPanel'

const STALE_MS = 3000
const MAX_PATHS = 300

export function Diagnostic({
  t,
  f,
  tel,
  phase,
  diag,
  channel,
  onCheck,
  onEnable,
}: {
  t: T
  f: Fmt
  tel: Telemetry
  phase: Phase
  diag: Diagnosis | null
  channel: Channel | null
  onCheck: () => void
  onEnable: () => void
}) {
  const [settings] = useSettings()
  const [msg, setMsg] = useState<string | null>(null)
  const [filter, setFilter] = useState('')
  const now = Date.now()
  const log = diag?.log
  const steps = connectionSteps({ t, f, tel, phase, diag, channel, settings, onCheck, onEnable, onMessage: setMsg })

  const sections = Object.entries(tel.state.sections).sort((a, b) => a[0].localeCompare(b[0]))
  const paths = Object.entries(tel.state.paths)
    .filter(([p]) => !filter || p.includes(filter))
    .sort((a, b) => a[0].localeCompare(b[0]))
  const r = tel.report
  return (
    <div className="diag">
      <Panel
        glyph="g-signal"
        title={t('Game connection')}
        tone="blue"
        aside={
          <button
            className="btn btn--ghost btn--xs"
            onClick={() => {
              tel.retry()
              onCheck()
            }}
          >
            <Icon name="i-undo" size={12} /> {t('Check')}
          </button>
        }
      >
        <ol className="steps">
          {steps.map((x, i) => (
            <Step key={i} state={x.state} title={x.title} action={x.action || undefined}>
              {x.text}
            </Step>
          ))}
        </ol>
        {msg && <p className="note">{msg}</p>}
        {r?.detail && (phase === 'error' || phase === 'incompatible-schema' || phase === 'reconnecting') && <p className="pn-note mono">{r.detail}</p>}
        <div className="pn-foot chips">
          {log?.fileVersion && <span className="chip">{t('Game {v}', { v: log.fileVersion })}</span>}
          {log?.build && <span className="chip">CL {log.build}</span>}
          <span className="chip">{t('Schema {v}', { v: diag?.schema.build ?? r?.schema.build ?? '?' })}</span>
        </div>
      </Panel>

      <div className="dash-grid">
        <Panel glyph="g-signal" title={t('Stream')} aside={r?.lastFrameAt ? <Age at={r.lastFrameAt} now={now} t={t} /> : undefined}>
          <div className="figs">
            <Figure label={t('Frames')} value={f.num(tel.state.frames)} />
            <Figure label={t('Per second')} value={f.num(tel.rate, 1)} />
            <Figure label={t('Lost')} value={f.num(tel.state.lost)} level={tel.state.lost ? 'low' : undefined} />
          </div>
          <div className="rd-list">
            <Reading
              glyph="g-alert"
              label={t('Fields unknown to the schema')}
              value={f.num(r?.unknownFields ?? 0)}
              level={r?.unknownFields ? 'low' : undefined}
            />
            <Reading glyph="g-alert" label={t('Unreadable frames')} value={f.num(r?.decodeErrors ?? 0)} level={r?.decodeErrors ? 'bad' : undefined} />
          </div>
          {sections.length > 0 && (
            <>
              <p className="label">{t('Sections received')}</p>
              <ul className="sec-list">
                {sections.map(([name, sec]) => (
                  <li key={name} className={now - sec.at > STALE_MS ? 'sec--stale' : undefined}>
                    <code>{name}</code>
                    <span>{now - sec.at < STALE_MS ? t('up to date') : t('{n} s ago', { n: Math.round((now - sec.at) / 1000) })}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Panel>

        <SchemaPanel t={t} tel={tel} onDone={onCheck} />
      </div>

      {paths.length > 0 && (
        <Panel glyph="g-file" title={t('Fields sent by the game')} aside={<span className="pn-count">{Object.keys(tel.state.paths).length}</span>}>
          <p className="pn-note">
            {t('What the game really sends, with the number of frames each field showed up in. A field at its default value (0, no) isn’t sent.')}
          </p>
          <input className="searchbox searchbox--sm" placeholder={t('Filter')} value={filter} onChange={(e) => setFilter(e.target.value)} />
          <ul className="paths">
            {paths.slice(0, MAX_PATHS).map(([p, n]) => (
              <li key={p}>
                <code>{p}</code>
                <span>{f.num(n)}</span>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {tel.last && (
        <details className="raw">
          <summary>
            <Glyph name="g-file" size={14} /> {t('Last frame received (JSON)')}
          </summary>
          <pre>{JSON.stringify(tel.last.frame, null, 2)}</pre>
        </details>
      )}
    </div>
  )
}
