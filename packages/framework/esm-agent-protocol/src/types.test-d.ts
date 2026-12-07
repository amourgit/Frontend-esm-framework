import { describe, expectTypeOf, it } from 'vitest';
import type {
  Action,
  ActionResult,
  CapabilityDescriptor,
  EXECUTION_MODES,
  Envelope,
  ExecutionMode,
  JOURNAL_ACTOR_KINDS,
  JournalEvent,
  Observation,
  PLANES,
  PRESENTATION_STYLES,
  Plane,
  PresentationStyle,
  RISK_CLASSES,
  RUN_COMMANDS,
  RiskClass,
  Run,
  RunCommand,
  RunState,
  Script,
  ScriptAction,
  ScriptCondition,
  ScriptStep,
  ScriptParameter,
  Step,
  StepState,
  Target,
  Tutorial,
  TutorialFormat,
} from './index.js';

describe('unions littérales (annexe A)', () => {
  it('ExecutionMode', () => {
    expectTypeOf<ExecutionMode>().toEqualTypeOf<'visual' | 'background' | 'free'>();
  });
  it('PresentationStyle', () => {
    expectTypeOf<PresentationStyle>().toEqualTypeOf<'direct' | 'didactic'>();
  });
  it('Plane', () => {
    expectTypeOf<Plane>().toEqualTypeOf<'interface' | 'provider'>();
  });
  it('RiskClass', () => {
    expectTypeOf<RiskClass>().toEqualTypeOf<'read' | 'write_reversible' | 'write_irreversible' | 'sensitive'>();
  });
  it('RunState', () => {
    expectTypeOf<RunState>().toEqualTypeOf<
      | 'planning'
      | 'awaiting_plan_approval'
      | 'running'
      | 'awaiting_approval'
      | 'paused'
      | 'succeeded'
      | 'partially_succeeded'
      | 'failed'
      | 'cancelled'
    >();
  });
  it('StepState', () => {
    expectTypeOf<StepState>().toEqualTypeOf<'pending' | 'running' | 'succeeded' | 'failed' | 'skipped'>();
  });
  it('TutorialFormat', () => {
    expectTypeOf<TutorialFormat>().toEqualTypeOf<'live' | 'guide' | 'sheet' | 'shots' | 'video'>();
  });
});

describe('Run et Step', () => {
  it('Run : champs obligatoires et facultatifs', () => {
    expectTypeOf<Run['runId']>().toEqualTypeOf<string>();
    expectTypeOf<Run['defaultMode']>().toEqualTypeOf<ExecutionMode>();
    expectTypeOf<Run['defaultStyle']>().toEqualTypeOf<PresentationStyle>();
    expectTypeOf<Run['state']>().toEqualTypeOf<RunState>();
    expectTypeOf<Run['plan']>().toEqualTypeOf<Step[]>();
    expectTypeOf<Run['schemaVersion']>().toEqualTypeOf<number>();
    expectTypeOf<Run['replayOf']>().toEqualTypeOf<{ scriptId: string; version: number } | undefined>();
  });
  it('Step : récursif par substeps', () => {
    expectTypeOf<Step['substeps']>().toEqualTypeOf<Step[] | undefined>();
    expectTypeOf<Step['successCriteria']>().toEqualTypeOf<Observation>();
    expectTypeOf<Step['state']>().toEqualTypeOf<StepState>();
    expectTypeOf<Step['modeLocked']>().toEqualTypeOf<boolean | undefined>();
  });
});

describe('Action, Target, Observation, ActionResult', () => {
  it('Action', () => {
    expectTypeOf<Action['params']>().toEqualTypeOf<Record<string, unknown>>();
    expectTypeOf<Action['plane']>().toEqualTypeOf<Plane>();
    expectTypeOf<Action['riskClass']>().toEqualTypeOf<RiskClass>();
    expectTypeOf<Action['expectedObservation']>().toEqualTypeOf<Observation | undefined>();
    expectTypeOf<Action['coveredByRequest']>().toEqualTypeOf<{ value: boolean; evidence?: string } | undefined>();
  });
  it('Target : tous les critères sont facultatifs, `within` est récursif', () => {
    expectTypeOf<Target>().toEqualTypeOf<{
      declaredId?: string;
      ref?: string;
      role?: string;
      name?: string;
      label?: string;
      text?: string;
      within?: Target;
      nth?: number;
      appId?: string;
      frameId?: string;
      route?: string;
    }>();
    // Un objet vide est une cible valide au niveau du type (la résolution exige un critère : F3.2).
    const empty: Target = Object.freeze({});
    expectTypeOf(empty).toEqualTypeOf<Target>();
  });
  it('Observation : union discriminée par `observe`', () => {
    expectTypeOf<Observation['observe']>().toEqualTypeOf<
      'route' | 'elementVisible' | 'textContains' | 'fieldValue' | 'recordField' | 'dialogClosed'
    >();
    expectTypeOf<Extract<Observation, { observe: 'route' }>>().toEqualTypeOf<{
      observe: 'route';
      equals: string;
    }>();
    expectTypeOf<Extract<Observation, { observe: 'elementVisible' }>['target']>().toEqualTypeOf<Target>();
    expectTypeOf<Extract<Observation, { observe: 'dialogClosed' }>>().toEqualTypeOf<{
      observe: 'dialogClosed';
    }>();
  });
  it('ActionResult', () => {
    expectTypeOf<ActionResult['ok']>().toEqualTypeOf<boolean>();
    expectTypeOf<ActionResult['durationMs']>().toEqualTypeOf<number>();
    expectTypeOf<ActionResult['error']>().toEqualTypeOf<
      { code: string; message: string; retryable: boolean } | null | undefined
    >();
    expectTypeOf<ActionResult['verification']>().toEqualTypeOf<
      { expected: Observation; observed: unknown; ok: boolean } | undefined
    >();
  });
});

describe('JournalEvent et CapabilityDescriptor', () => {
  it('JournalEvent', () => {
    expectTypeOf<JournalEvent['seq']>().toEqualTypeOf<number>();
    expectTypeOf<JournalEvent['actor']>().toEqualTypeOf<{
      kind: 'agent' | 'user' | 'system';
      id: string;
    }>();
    expectTypeOf<JournalEvent['data']>().toEqualTypeOf<Record<string, unknown>>();
    expectTypeOf<JournalEvent['prevHash']>().toEqualTypeOf<string>();
  });
  it('CapabilityDescriptor', () => {
    expectTypeOf<CapabilityDescriptor['plane']>().toEqualTypeOf<Plane>();
    expectTypeOf<CapabilityDescriptor['riskClass']>().toEqualTypeOf<RiskClass>();
    expectTypeOf<CapabilityDescriptor['idempotent']>().toEqualTypeOf<boolean>();
    expectTypeOf<CapabilityDescriptor['supportsDryRun']>().toEqualTypeOf<boolean>();
    expectTypeOf<CapabilityDescriptor['timeoutMs']>().toEqualTypeOf<number>();
    expectTypeOf<CapabilityDescriptor['requiredPrivileges']>().toEqualTypeOf<string[] | undefined>();
    expectTypeOf<CapabilityDescriptor['requiredPermissions']>().toEqualTypeOf<string[] | undefined>();
    expectTypeOf<CapabilityDescriptor['deprecated']>().toEqualTypeOf<
      { since: string; removeAfter: string } | undefined
    >();
    expectTypeOf<CapabilityDescriptor['visualEquivalent']>().toEqualTypeOf<
      { route: string; form?: string } | null | undefined
    >();
  });
});

describe('Script, ScriptParameter, Tutorial', () => {
  it('Script', () => {
    expectTypeOf<Script['visibility']>().toEqualTypeOf<'private' | 'team' | 'instance'>();
    expectTypeOf<Script['parameters']>().toEqualTypeOf<ScriptParameter[]>();
    expectTypeOf<Script['steps']>().toEqualTypeOf<ScriptStep[]>();
    expectTypeOf<Script['meta']>().toEqualTypeOf<{
      apps: string[];
      runtimeVersion: string;
      createdAt: string;
      appVersions?: Record<string, string>;
    }>();
  });
  it('ScriptParameter', () => {
    expectTypeOf<ScriptParameter['type']>().toEqualTypeOf<
      'text' | 'number' | 'date' | 'choice' | 'reference' | 'file'
    >();
    expectTypeOf<ScriptParameter['required']>().toEqualTypeOf<boolean>();
    expectTypeOf<ScriptParameter['sensitive']>().toEqualTypeOf<boolean | undefined>();
  });
  it('Tutorial', () => {
    expectTypeOf<Tutorial['status']>().toEqualTypeOf<'draft' | 'review' | 'published' | 'needs_review' | 'archived'>();
    expectTypeOf<Tutorial['scriptRef']>().toEqualTypeOf<{ scriptId: string; version: number }>();
    expectTypeOf<keyof Tutorial['formats']>().toEqualTypeOf<TutorialFormat>();
  });
});

describe('Envelope<T>', () => {
  it('forme normative { v, id, type, ts, replyTo?, payload }', () => {
    expectTypeOf<Envelope<{ a: 1 }>>().toEqualTypeOf<{
      v: number;
      id: string;
      type: string;
      ts: number;
      replyTo?: string;
      payload: { a: 1 };
    }>();
  });
  it('le payload suit le paramètre de type', () => {
    expectTypeOf<Envelope<string>['payload']>().toEqualTypeOf<string>();
    expectTypeOf<Envelope<Run>['payload']>().toEqualTypeOf<Run>();
  });
});

describe('listes d’énumération des validateurs = unions de types', () => {
  it('sont identiques', () => {
    expectTypeOf<(typeof EXECUTION_MODES)[number]>().toEqualTypeOf<ExecutionMode>();
    expectTypeOf<(typeof PRESENTATION_STYLES)[number]>().toEqualTypeOf<PresentationStyle>();
    expectTypeOf<(typeof PLANES)[number]>().toEqualTypeOf<Plane>();
    expectTypeOf<(typeof RISK_CLASSES)[number]>().toEqualTypeOf<RiskClass>();
    expectTypeOf<(typeof RUN_COMMANDS)[number]>().toEqualTypeOf<RunCommand>();
    expectTypeOf<(typeof JOURNAL_ACTOR_KINDS)[number]>().toEqualTypeOf<JournalEvent['actor']['kind']>();
  });
});

describe('ScriptStep et ScriptAction (décision I10)', () => {
  it('un script décrit une procédure : pas d’état d’exécution dans ses étapes', () => {
    expectTypeOf<ScriptStep>().not.toHaveProperty('state');
    expectTypeOf<ScriptStep['actions']>().toEqualTypeOf<ScriptAction[]>();
    expectTypeOf<ScriptStep['successCriteria']>().toEqualTypeOf<Observation | undefined>();
    expectTypeOf<ScriptStep['mode']>().toEqualTypeOf<ExecutionMode>();
  });
  it('ScriptAction : capacité, cible facultative, paramètres, condition facultative', () => {
    expectTypeOf<ScriptAction['capability']>().toEqualTypeOf<string>();
    expectTypeOf<ScriptAction['target']>().toEqualTypeOf<Target | undefined>();
    expectTypeOf<ScriptAction['params']>().toEqualTypeOf<Record<string, unknown>>();
    expectTypeOf<ScriptAction['onlyIf']>().toEqualTypeOf<ScriptCondition | undefined>();
    expectTypeOf<ScriptCondition>().toEqualTypeOf<'ui-field-absent'>();
  });
});
