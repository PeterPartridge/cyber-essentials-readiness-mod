// The mod's type contract: the rules file, the state file, the readiness
// picture computed from them, and the values the mod keeps in $.state.

export type AutoFailRuleId = 'cloud-mfa' | 'patch-14-days' | 'unsupported-software'
export type ControlId =
  | 'firewalls'
  | 'secure-configuration'
  | 'security-update-management'
  | 'user-access-control'
  | 'malware-protection'

export type Check = {
  id: string
  ref?: string
  text: string
  autoFail: boolean
  autoFailRule?: AutoFailRuleId
  evidenceHint: string
  agentPromptTemplate: string | null
  /** A Cyber Essentials Plus audit test, from the plus rules file. */
  plus?: boolean
}

export type Control = { id: ControlId; name: string; checks: Check[] }

export type Rules = {
  version: string
  questionSet: string
  effectiveFrom: string
  source: string
  note?: string
  autoFailRules: { id: AutoFailRuleId; name: string; text: string }[]
  controls: Control[]
}

/** rules/plus-v<version>.json: the extra checks of a Cyber Essentials Plus audit, by control. */
export type PlusRules = {
  version: string
  level: 'plus'
  source: string
  note?: string
  controls: { id: ControlId; checks: Check[] }[]
}

export type Target = 'ce' | 'ce-plus'

export type Advisory = {
  kind: 'contradiction' | 'stale' | 'no-answer' | 'secret' | 'scope'
  checkId?: string
  text: string
}

export type Status = 'pass' | 'fail' | 'unknown'
export type MfaState = 'on' | 'off' | 'partial' | 'unknown'

export type Attachment = { path: string; caption?: string }

export type Result = {
  checkId: string
  status: Status
  evidence?: string
  source?: { kind?: 'tool' | 'agent' | 'upload' | 'person'; detail?: string; query?: string; at?: string }
  answer?: string
  attachments?: Attachment[]
  verifiedBy?: string
  fix?: string
  owner?: string
  effort?: 'S' | 'M' | 'L'
}

export type State = {
  schema: 1
  rulesVersion: string
  organisation?: {
    name?: string
    staffCount?: number
    legalEntities?: string[]
    scope?: 'whole' | 'partial'
    scopeJustification?: string
    /** Which certificate the organisation is preparing for; Cyber Essentials when left out. */
    target?: Target
  }
  certificate?: { status?: 'none' | 'active' | 'expired'; expiresOn?: string }
  lastCheckedAt?: string
  inventory?: {
    devices?: { type: string; owner?: 'company' | 'employee' | 'home'; os?: string; osVersion?: string; count?: number }[]
    cloudServices?: { name: string; mfaAvailable?: boolean; mfaUsers?: MfaState; mfaAdmins?: MfaState }[]
    networkDevices?: { type: string; issuedByOrg?: boolean; firmware?: string }[]
    software?: { name: string; version?: string; supported?: boolean }[]
  }
  results?: Result[]
}

export type CheckView = {
  check: Check
  controlId: ControlId
  controlName: string
  status: Status
  result: Result | undefined
}

export type Counts = { pass: number; fail: number; unknown: number }

export type ControlView = { id: ControlId; name: string; counts: Counts; checks: CheckView[] }

export type AutoFailView = { id: AutoFailRuleId; name: string; status: Status; checks: CheckView[] }

export type ScopeView = {
  scope: 'whole' | 'partial' | 'unknown'
  devices: { type: string; owner: string; count: number }[]
  deviceTotal: number
  cloudServices: number
  networkDevices: number
  legalEntities: number
}

export type Assessment = {
  target: Target
  rulesVersion: string
  questionSet: string
  organisation: string
  lastCheckedAt: string | undefined
  renewal: { expiresOn: string; daysRemaining: number } | undefined
  certificateStatus: 'none' | 'active' | 'expired' | 'unknown'
  isReady: boolean
  counts: Counts
  autoFails: AutoFailView[]
  controls: ControlView[]
  /** FAIL and UNKNOWN checks: auto-fails first, then FAIL before UNKNOWN, then rules order. */
  gaps: CheckView[]
  scope: ScopeView
  /** Plain-English warnings: older rules, results naming no known check. */
  warnings: string[]
  /** What an assessor would query: contradictions, stale evidence, missing answers, possible secrets, scope. */
  advisories: Advisory[]
}

/** What the panel, status line and toasts are drawn from. */
export type Snapshot =
  | { kind: 'loading' }
  | { kind: 'missing' }
  | { kind: 'invalid'; errors: string[] }
  | { kind: 'no-rules'; errors: string[] }
  | { kind: 'ok'; assessment: Assessment }

declare module 'claude-code' {
  interface PluginState {
    'cyber-essentials-readiness-mod': {
      snapshot: Shaped<Snapshot>
      /** The control whose checks the panel shows, or null. */
      expanded: string | null
      /** Auto-fail statuses last seen in this session, to toast one turning FAIL; null before the first look. */
      autoFailSeen: Shaped<Partial<Record<AutoFailRuleId, Status>> | null>
    }
  }
}
