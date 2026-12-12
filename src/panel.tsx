// The "Cyber Essentials" pane. Everything shown from the state file goes in
// as Text children, which the surfaces draw as plain text: no markup in it
// is interpreted, so a value in the file cannot change what the pane does.

import type { EngineInterface, RenderInput } from 'claude-code'

import type { Assessment, CheckView, ControlView, Snapshot } from '../types'
import { formatDate, oneLine, plural, STATUS, statusLabel } from './format'
import { advisoryLine } from './advisories'
import { PLUS_NOTE, renewalTimeline, stepLabel } from './timeline'
import { verdictText } from './verdict'
import { byUrgency, countsText, headline, LIGHT, lightLabel, lightOf, nextStep, type Light } from './lights'

export const PANE_ID = 'ce-readiness'
export const PANE_TITLE = 'Cyber Essentials'

type Ui = ReturnType<EngineInterface['ui']['resolve']>
type Props = {
  ui: Ui
  expanded: string | null
  onToggle: (controlId: string) => void
  onStart: () => void
  onAnswer: (checkId: string) => void
}

const Section = ({ ui, title }: { ui: Ui; title: string }) => (
  <ui.Box marginTop={1}>
    <ui.Text bold>{title}</ui.Text>
  </ui.Box>
)

const StatusText = ({ ui, view }: { ui: Ui; view: Pick<CheckView, 'status'> }) => (
  <ui.Text color={STATUS[view.status].color} bold>
    {statusLabel(view.status)}
  </ui.Text>
)

const LightText = ({ ui, light }: { ui: Ui; light: Light }) => (
  <ui.Text color={LIGHT[light].color} bold>
    {lightLabel(light)}
  </ui.Text>
)

const daysLeft = (days: number): string =>
  days > 0 ? `${plural(days, 'day')} left` : days === 0 ? 'due today' : `${plural(-days, 'day')} ago`

const Header = ({ ui, a, folder }: { ui: Ui; a: Assessment; folder: string }) => {
  const renewal = a.renewal
  return (
    <ui.Box flexDirection="column">
      <ui.Text bold wrap="wrap">{a.organisation}</ui.Text>
      <ui.Text dimColor wrap="wrap">
        {a.target === 'ce-plus' ? 'Cyber Essentials Plus · ' : ''}Requirements v{a.rulesVersion} ({a.questionSet})
        {a.lastCheckedAt ? ` · checked ${formatDate(a.lastCheckedAt)}` : ' · not checked yet'}
      </ui.Text>
      {renewal ? (
        <ui.Text
          wrap="wrap"
          color={renewal.daysRemaining <= 30 ? 'error' : renewal.daysRemaining <= 60 ? 'warning' : undefined}
        >
          Certificate {renewal.daysRemaining < 0 ? 'expired' : 'renews'} {formatDate(renewal.expiresOn)} · {daysLeft(renewal.daysRemaining)}
        </ui.Text>
      ) : (
        <ui.Text dimColor>No certificate renewal date recorded</ui.Text>
      )}
      <ui.Text dimColor wrap="wrap">Answers and evidence pack: {folder}</ui.Text>
    </ui.Box>
  )
}

const Verdict = ({ ui, a }: { ui: Ui; a: Assessment }) => {
  const light = lightOf(a.counts)
  const next = nextStep(a)
  return (
    <ui.Box marginTop={1} borderStyle="round" borderColor={LIGHT[light].color} paddingX={1} flexDirection="column">
      <ui.Text bold color={LIGHT[light].color} wrap="wrap">
        {lightLabel(light)} · {verdictText(a)}
      </ui.Text>
      <ui.Text wrap="wrap">{headline(a)}</ui.Text>
      {next !== undefined && <ui.Text dimColor wrap="wrap">{next}</ui.Text>}
    </ui.Box>
  )
}

const AutoFails = ({ ui, a }: { ui: Ui; a: Assessment }) => (
  <ui.Box flexDirection="column">
    <Section ui={ui} title="Must-pass checks (auto-fails)" />
    <ui.Box flexDirection="row" flexWrap="wrap" columnGap={1}>
      {a.autoFails.map(tile => (
        <ui.Box key={tile.id} borderStyle="round" borderColor={STATUS[tile.status].color} paddingX={1} minWidth={22}>
          <StatusText ui={ui} view={tile} />
          <ui.Text> {tile.name}</ui.Text>
        </ui.Box>
      ))}
    </ui.Box>
  </ui.Box>
)

const CheckRow = ({ ui, view, onAnswer }: { ui: Ui; view: CheckView; onAnswer: (checkId: string) => void }) => {
  const result = view.result
  const isPass = view.status === 'pass'
  return (
    <ui.Box flexDirection="column" marginLeft={2} marginTop={1}>
      <ui.Box flexDirection="row" columnGap={1}>
        <StatusText ui={ui} view={view} />
        {view.check.autoFail && <ui.Text color="error">must-pass</ui.Text>}
      </ui.Box>
      <ui.Text wrap="wrap">{view.check.text}</ui.Text>
      <ui.Text dimColor wrap="truncate-end">
        Evidence: {result?.evidence ? oneLine(result.evidence) : `none yet (${view.check.evidenceHint})`}
      </ui.Text>
      {!isPass && <ui.Text wrap="wrap">Fix: {result?.fix ? result.fix : 'not set'}</ui.Text>}
      {!isPass && <ui.Text dimColor wrap="truncate-end">Owner: {result?.owner ? result.owner : 'not set'}</ui.Text>}
      {!isPass && (
        <ui.Box marginTop={1}>
          <ui.Button key={`answer-${view.check.id}`} onPress={() => onAnswer(view.check.id)}>
            ✎ Answer this check
          </ui.Button>
        </ui.Box>
      )}
    </ui.Box>
  )
}

type ControlRowProps = { ui: Ui; control: ControlView; isOpen: boolean; onToggle: (id: string) => void; onAnswer: (checkId: string) => void }

const ControlRow = ({ ui, control, isOpen, onToggle, onAnswer }: ControlRowProps) => {
  const { pass, fail, unknown } = control.counts
  const total = pass + fail + unknown
  const light = lightOf(control.counts)
  return (
    <ui.Box flexDirection="column" marginTop={1}>
      <ui.Button key={`control-${control.id}`} plain onPress={() => onToggle(control.id)}>
        {isOpen ? '▾ ' : '▸ '}
        <LightText ui={ui} light={light} /> {control.name}
      </ui.Button>
      <ui.Box marginLeft={2} flexDirection="column">
        <ui.Text dimColor wrap="wrap">
          {countsText(control.counts)} · {isOpen ? 'press to hide' : `press to see ${plural(total, 'check')}`}
        </ui.Text>
        <ui.Progress label={`${pass} of ${total} pass`} value={pass} max={total} color={LIGHT[light].color} />
      </ui.Box>
      {isOpen && byUrgency(control.checks).map(view => <CheckRow key={view.check.id} ui={ui} view={view} onAnswer={onAnswer} />)}
      {isOpen && (fail > 0 || unknown > 0 || total > 3) && (
        <ui.Box marginLeft={2} marginTop={1}>
          <ui.Button key={`hide-${control.id}`} plain onPress={() => onToggle(control.id)}>
            ▴ Hide {control.name} checks
          </ui.Button>
        </ui.Box>
      )}
    </ui.Box>
  )
}

const Legend = ({ ui }: { ui: Ui }) => (
  <ui.Box flexDirection="column" marginTop={1}>
    <ui.Text dimColor wrap="wrap">
      <ui.Text color={LIGHT.red.color}>{lightLabel('red')}</ui.Text> something fails ·{' '}
      <ui.Text color={LIGHT.amber.color}>{lightLabel('amber')}</ui.Text> nothing fails, some unknown ·{' '}
      <ui.Text color={LIGHT.green.color}>{lightLabel('green')}</ui.Text> all pass
    </ui.Text>
  </ui.Box>
)

const Scope = ({ ui, a }: { ui: Ui; a: Assessment }) => {
  const s = a.scope
  const scope = s.scope === 'whole' ? 'Whole organisation' : s.scope === 'partial' ? 'Partial scope' : 'Scope not set'
  return (
    <ui.Box flexDirection="column">
      <Section ui={ui} title="Scope" />
      <ui.Text wrap="wrap">
        {scope} · {s.legalEntities} legal {s.legalEntities === 1 ? 'entity' : 'entities'}
      </ui.Text>
      <ui.Text wrap="wrap">{plural(s.deviceTotal, 'device')}</ui.Text>
      {s.devices.map(row => (
        <ui.Text key={`${row.type}-${row.owner}`} dimColor wrap="wrap">
          {'  '}
          {row.type} ({row.owner}): {row.count}
        </ui.Text>
      ))}
      <ui.Text wrap="wrap">
        {plural(s.cloudServices, 'cloud service')} · {plural(s.networkDevices, 'network device')}
      </ui.Text>
    </ui.Box>
  )
}

const Advisories = ({ ui, a }: { ui: Ui; a: Assessment }) =>
  a.advisories.length === 0 ? null : (
    <ui.Box flexDirection="column">
      <Section ui={ui} title={`Worth checking (${a.advisories.length})`} />
      {a.advisories.map((advisory, index) => (
        <ui.Text key={`advisory-${index}`} color={advisory.kind === 'secret' ? 'error' : 'warning'} wrap="wrap">
          ! {advisoryLine(advisory)}
        </ui.Text>
      ))}
    </ui.Box>
  )

const Timeline = ({ ui, a }: { ui: Ui; a: Assessment }) => {
  const steps = renewalTimeline(a.renewal)
  if (steps.length === 0) return null
  return (
    <ui.Box flexDirection="column">
      <Section ui={ui} title="Renewal timeline" />
      {steps.map(step => (
        <ui.Text key={`step-${step.days}`} bold={step.state === 'now'} dimColor={step.state === 'done'} wrap="wrap">
          {stepLabel(step)}
        </ui.Text>
      ))}
      {a.target === 'ce-plus' && <ui.Text dimColor wrap="wrap">{PLUS_NOTE}</ui.Text>}
    </ui.Box>
  )
}

const Empty = ({ ui, onStart, folder }: Pick<Props, 'ui' | 'onStart'> & { folder?: string }) => (
  <ui.Box flexDirection="column">
    <ui.Text wrap="wrap">
      Tracks how ready your organisation is for Cyber Essentials. No check has been run in this project yet.
    </ui.Text>
    {folder !== undefined && <ui.Text dimColor wrap="wrap">Answers will be kept in {folder}</ui.Text>}
    <ui.Box marginTop={1}>
      <ui.Button key="start" variant="primary" onPress={onStart}>
        Start the check
      </ui.Button>
    </ui.Box>
    <ui.Text dimColor wrap="wrap">Or type /ce-check in the chat.</ui.Text>
  </ui.Box>
)

const Problem = ({ ui, title, errors, hint }: { ui: Ui; title: string; errors: string[]; hint: string }) => (
  <ui.Box flexDirection="column">
    <ui.Text bold color="error" wrap="wrap">
      ✗ {title}
    </ui.Text>
    {errors.slice(0, 6).map((error, index) => (
      <ui.Text key={`error-${index}`} wrap="wrap">
        • {error}
      </ui.Text>
    ))}
    {errors.length > 6 && <ui.Text dimColor>…and {errors.length - 6} more</ui.Text>}
    <ui.Box marginTop={1}>
      <ui.Text dimColor wrap="wrap">{hint}</ui.Text>
    </ui.Box>
  </ui.Box>
)

export const Panel = ({ snapshot, ...props }: Props & { snapshot: Snapshot }) => {
  const { ui } = props
  switch (snapshot.kind) {
    case 'loading':
      return <ui.Text dimColor>Reading your readiness answers…</ui.Text>
    case 'missing':
      return <Empty ui={ui} onStart={props.onStart} folder={snapshot.folder} />
    case 'invalid':
      return (
        <Problem
          ui={ui}
          title="The readiness file can't be used"
          errors={snapshot.errors}
          hint={`Fix ${snapshot.folder}/state.json, or run /ce-check and ask Claude to help. Nothing else has changed.`}
        />
      )
    case 'no-rules':
      return <Problem ui={ui} title="The mod's rules file is broken" errors={snapshot.errors} hint="Reinstall or update the mod." />
    case 'ok': {
      const a = snapshot.assessment
      return (
        <ui.Box flexDirection="column">
          <Header ui={ui} a={a} folder={snapshot.folder} />
          {a.warnings.map((warning, index) => (
            <ui.Text key={`warning-${index}`} color="warning" wrap="wrap">
              ! {warning}
            </ui.Text>
          ))}
          <Verdict ui={ui} a={a} />
          <AutoFails ui={ui} a={a} />
          <Advisories ui={ui} a={a} />
          <Timeline ui={ui} a={a} />
          <Section ui={ui} title="Controls" />
          {a.controls.map(control => (
            <ControlRow
              key={control.id}
              ui={ui}
              control={control}
              isOpen={props.expanded === control.id}
              onToggle={props.onToggle}
              onAnswer={props.onAnswer}
            />
          ))}
          <Legend ui={ui} />
          <Scope ui={ui} a={a} />
        </ui.Box>
      )
    }
  }
}

export type PaneInput = RenderInput<'Pane'>
