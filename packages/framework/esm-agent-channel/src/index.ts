export {
  AgentChannel,
  ChannelError,
  HANDSHAKE_FAILED_CLOSE_CODE,
  HEARTBEAT_TIMEOUT_CLOSE_CODE,
  MESSAGE_TOO_BIG_CLOSE_CODE,
  PROTOCOL_MISMATCH_CLOSE_CODE,
} from './agent-channel.js';
export type {
  AgentChannelOptions,
  ChannelAuth,
  ChannelCloseReason,
  ChannelErrorCode,
  ChannelState,
  ChannelStateChange,
  HeartbeatOptions,
  ReconnectOptions,
  SessionInfo,
  SessionOptions,
  WebSocketConstructorLike,
  WebSocketLike,
} from './agent-channel.js';
