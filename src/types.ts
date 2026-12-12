// The shapes of the rules file and the state file, as their schemas in
// schema/ describe them.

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
