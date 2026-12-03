import { describe, expectTypeOf, it } from 'vitest';
import type {
  ActionResult,
  AgentMessage,
  CapabilityDescriptor,
  ClientMessage,
  ClientMessageType,
  ConversationMessagePayload,
  Envelope,
  ExecutionMode,
  JournalEvent,
  MessagePayloads,
  MessageType,
  PendingApproval,
  PresentationStyle,
  RunCommand,
  RunControlPayload,
  RunState,
  ServerMessage,
  ServerMessageType,
  Step,
  TypedEnvelope,
} from './index.js';

describe('les 23 messages du catalogue (F1.2 + décision I6)', () => {
  it('MessageType : exactement les 23 types, ni plus ni moins', () => {
    expectTypeOf<MessageType>().toEqualTypeOf<
      | 'session.hello'
      | 'session.welcome'
      | 'context.update'
      | 'tools.sync'
      | 'tools.delta'
      | 'tool.call'
      | 'tool.result'
      | 'tool.cancel'
      | 'run.event'
      | 'run.snapshot'
      | 'run.control'
      | 'run.observation'
      | 'run.sync'
      | 'conversation.message'
      | 'conversation.audio'
      | 'conversation.delta'
      | 'conversation.audio_chunk'
      | 'conversation.end'
      | 'conversation.error'
      | 'speech.request'
      | 'speech.audio'
      | 'ping'
      | 'pong'
    >();
  });

  it('chaque message a un seul sens : navigateur→backend ou backend→navigateur', () => {
    expectTypeOf<ClientMessageType & ServerMessageType>().toEqualTypeOf<never>();
    expectTypeOf<ClientMessageType | ServerMessageType>().toEqualTypeOf<MessageType>();
    expectTypeOf<ClientMessageType>().toEqualTypeOf<
      | 'session.hello'
      | 'context.update'
      | 'tools.sync'
      | 'tools.delta'
      | 'tool.result'
      | 'run.control'
      | 'run.observation'
      | 'run.sync'
      | 'conversation.message'
      | 'conversation.audio'
      | 'speech.request'
      | 'ping'
    >();
    expectTypeOf<ServerMessageType>().toEqualTypeOf<
      | 'session.welcome'
      | 'tool.call'
      | 'tool.cancel'
      | 'run.event'
      | 'run.snapshot'
      | 'conversation.delta'
      | 'conversation.audio_chunk'
      | 'conversation.end'
      | 'conversation.error'
      | 'speech.audio'
      | 'pong'
    >();
  });
});

describe('payloads', () => {
  it('session.welcome : sessionId, protocole retenu, capacités retenues', () => {
    expectTypeOf<MessagePayloads['session.welcome']>().toEqualTypeOf<{
      sessionId: string;
      protocol: number;
      capabilities: string[];
      heartbeatMs?: number;
    }>();
  });

  it('conversation.audio et conversation.audio_chunk (voix)', () => {
    expectTypeOf<MessagePayloads['conversation.audio']>().toEqualTypeOf<{
      base64Audio: string;
      mimeType: string;
      mode?: string;
      transcriptHint?: string;
    }>();
    expectTypeOf<MessagePayloads['conversation.audio_chunk']>().toEqualTypeOf<{
      base64: string;
      seq: number;
      sampleRate?: number;
      final?: boolean;
    }>();
  });

  it('session.hello (F2.2)', () => {
    expectTypeOf<MessagePayloads['session.hello']>().toEqualTypeOf<{
      clientId: string;
      protocol: number;
      locale?: string;
      capabilities: string[];
      resumeSessionId?: string;
    }>();
  });

  it('catalogue : tools.sync et tools.delta portent des CapabilityDescriptor', () => {
    expectTypeOf<MessagePayloads['tools.sync']['capabilities']>().toEqualTypeOf<CapabilityDescriptor[]>();
    expectTypeOf<MessagePayloads['tools.delta']['upsert']>().toEqualTypeOf<CapabilityDescriptor[]>();
    expectTypeOf<MessagePayloads['tools.delta']['removed']>().toEqualTypeOf<string[]>();
    expectTypeOf<MessagePayloads['tools.sync']['revision']>().toEqualTypeOf<number>();
  });

  it('tool.call, tool.result, tool.cancel', () => {
    expectTypeOf<MessagePayloads['tool.call']['jws']>().toEqualTypeOf<string | undefined>();
    expectTypeOf<MessagePayloads['tool.call']['arguments']>().toEqualTypeOf<Record<string, unknown>>();
    expectTypeOf<MessagePayloads['tool.call']['actionId']>().toEqualTypeOf<string | undefined>();
    expectTypeOf<MessagePayloads['tool.result']['result']>().toEqualTypeOf<ActionResult>();
    expectTypeOf<MessagePayloads['tool.result']['callId']>().toEqualTypeOf<string>();
    expectTypeOf<MessagePayloads['tool.cancel']>().toEqualTypeOf<{ callId: string }>();
  });

  it('run.event : runId, seq, ts, event (§12.5)', () => {
    expectTypeOf<MessagePayloads['run.event']>().toEqualTypeOf<{
      runId: string;
      seq: number;
      ts: string;
      event: JournalEvent;
    }>();
  });

  it('run.snapshot : état, plan, dernier seq, accord en attente (§12.5)', () => {
    expectTypeOf<MessagePayloads['run.snapshot']['state']>().toEqualTypeOf<RunState>();
    expectTypeOf<MessagePayloads['run.snapshot']['plan']>().toEqualTypeOf<Step[]>();
    expectTypeOf<MessagePayloads['run.snapshot']['lastSeq']>().toEqualTypeOf<number>();
    expectTypeOf<MessagePayloads['run.snapshot']['pendingApproval']>().toEqualTypeOf<PendingApproval | null>();
  });

  it('run.sync et run.observation', () => {
    expectTypeOf<MessagePayloads['run.sync']>().toEqualTypeOf<{ runId: string; afterSeq: number }>();
    expectTypeOf<MessagePayloads['run.observation']['kind']>().toEqualTypeOf<
      'user_intervention' | 'guided_step_done' | 'view_changed'
    >();
  });

  it('conversation.message : `options` facultatif, `mode` inchangé (M8)', () => {
    expectTypeOf<ConversationMessagePayload['mode']>().toEqualTypeOf<string | undefined>();
    expectTypeOf<ConversationMessagePayload['options']>().toEqualTypeOf<
      { executionMode?: ExecutionMode; presentationStyle?: PresentationStyle } | undefined
    >();
  });

  it('conversation.delta / end / error, speech.*, ping / pong', () => {
    expectTypeOf<MessagePayloads['conversation.delta']>().toEqualTypeOf<{ text: string }>();
    expectTypeOf<MessagePayloads['conversation.end']>().toEqualTypeOf<{ text?: string }>();
    expectTypeOf<MessagePayloads['conversation.error']>().toEqualTypeOf<{ message: string; code?: string }>();
    expectTypeOf<MessagePayloads['speech.request']>().toEqualTypeOf<{ text: string; voice?: string }>();
    expectTypeOf<MessagePayloads['speech.audio']>().toEqualTypeOf<{
      audioBase64: string | null;
      error?: string;
    }>();
    expectTypeOf<MessagePayloads['ping']>().toEqualTypeOf<{ t: number }>();
    expectTypeOf<MessagePayloads['pong']>().toEqualTypeOf<{ t: number }>();
  });
});

describe('run.control : commandes', () => {
  it('RunCommand : les 8 commandes de §17.4', () => {
    expectTypeOf<RunCommand>().toEqualTypeOf<
      'pause' | 'resume' | 'cancel' | 'next' | 'approve' | 'deny' | 'set_style' | 'set_mode'
    >();
    expectTypeOf<RunControlPayload['command']>().toEqualTypeOf<RunCommand>();
  });

  it('approve et deny exigent un approvalId ; set_style et set_mode exigent leur valeur', () => {
    expectTypeOf<Extract<RunControlPayload, { command: 'approve' }>['approvalId']>().toEqualTypeOf<string>();
    expectTypeOf<Extract<RunControlPayload, { command: 'deny' }>['approvalId']>().toEqualTypeOf<string>();
    expectTypeOf<Extract<RunControlPayload, { command: 'set_style' }>['payload']>().toEqualTypeOf<{
      style: PresentationStyle;
    }>();
    expectTypeOf<Extract<RunControlPayload, { command: 'set_mode' }>['payload']>().toEqualTypeOf<{
      mode: ExecutionMode;
    }>();
  });

  it('pause, resume, cancel et next ne portent ni approvalId ni payload', () => {
    expectTypeOf<Extract<RunControlPayload, { command: 'pause' }>>().toEqualTypeOf<{
      runId: string;
      command: 'pause';
    }>();
    expectTypeOf<Extract<RunControlPayload, { command: 'resume' }>>().toEqualTypeOf<{
      runId: string;
      command: 'resume';
    }>();
    expectTypeOf<Extract<RunControlPayload, { command: 'cancel' }>>().toEqualTypeOf<{
      runId: string;
      command: 'cancel';
    }>();
    expectTypeOf<Extract<RunControlPayload, { command: 'next' }>>().toEqualTypeOf<{
      runId: string;
      command: 'next';
    }>();
  });
});

describe('enveloppes typées', () => {
  it('TypedEnvelope lie le type et le payload', () => {
    expectTypeOf<TypedEnvelope<'ping'>['type']>().toEqualTypeOf<'ping'>();
    expectTypeOf<TypedEnvelope<'ping'>['payload']>().toEqualTypeOf<{ t: number }>();
    expectTypeOf<TypedEnvelope<'ping'>>().toExtend<Envelope<{ t: number }>>();
  });

  it('AgentMessage = ClientMessage | ServerMessage, discriminé par `type`', () => {
    expectTypeOf<AgentMessage>().toEqualTypeOf<ClientMessage | ServerMessage>();
    expectTypeOf<AgentMessage['type']>().toEqualTypeOf<MessageType>();
    expectTypeOf<Extract<AgentMessage, { type: 'tool.call' }>['payload']['tool']>().toEqualTypeOf<string>();
    expectTypeOf<Extract<ClientMessage, { type: 'tool.call' }>>().toEqualTypeOf<never>();
  });
});
