/** All possible states of the voice agent lifecycle. */
export type AgentStatus =
  | 'idle'          // Not connected, microphone off
  | 'connecting'    // WebSocket handshake in progress
  | 'ready'         // Connected, mic off, waiting for user
  | 'listening'     // VAD active, capturing user speech
  | 'thinking'      // ASR complete, LLM generating
  | 'speaking'      // TTS playing back response
  | 'error';        // Connection or pipeline error

/** A single entry in the visible conversation transcript. */
export interface TranscriptEntry {
  id: string;           // nanoid for React key
  role: 'user' | 'agent';
  text: string;
  timestamp: number;    // Date.now()
  isPartial?: boolean;  // true while ASR is still streaming
}

/** Latency metrics reported by the backend telemetry frames. */
export interface LatencyMetrics {
  audioInToAsrMs?: number;
  llmTtftMs?: number;
  ttsChunkMs?: number;
  totalRoundTripMs?: number;
}
