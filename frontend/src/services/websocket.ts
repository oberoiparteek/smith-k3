export type ControlMessage =
  | { type: 'server_vad_start' }
  | { type: 'server_vad_end' }
  | { type: 'interrupt_playback' }
  | { type: 'client_interrupt' }
  | { type: 'telemetry'; stage: string; text?: string; metrics?: Record<string, number> };

export interface VoiceWebSocketOptions {
  url: string;
  onAudioChunkReceived: (pcmBuffer: ArrayBuffer) => void;
  onControlMessageReceived: (message: ControlMessage) => void;
  onOpen?: () => void;
  onClose?: (code: number, reason: string, wasClean: boolean) => void;
}

export class VoiceWebSocketClient {
  private socket: WebSocket | null = null;
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 5;
  private options: VoiceWebSocketOptions;
  private reconnectTimeout: number | null = null;
  private isIntentionalDisconnect = false;

  constructor(options: VoiceWebSocketOptions) {
    this.options = options;
  }

  connect() {
    this.isIntentionalDisconnect = false;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const host = window.location.host;
    
    // If URL starts with /, make it absolute WS url
    let wsUrl = this.options.url;
    if (wsUrl.startsWith('/')) {
      wsUrl = `${protocol}//${host}${wsUrl}`;
    }

    this.socket = new WebSocket(wsUrl);
    this.socket.binaryType = 'arraybuffer';

    this.socket.onopen = () => {
      this.reconnectAttempts = 0;
      this.options.onOpen?.();
    };

    this.socket.onmessage = (event) => {
      if (event.data instanceof ArrayBuffer) {
        this.options.onAudioChunkReceived(event.data);
      } else if (typeof event.data === 'string') {
        try {
          const message = JSON.parse(event.data) as ControlMessage;
          this.options.onControlMessageReceived(message);
        } catch (e) {
          console.error('Failed to parse WS message', e);
        }
      }
    };

    this.socket.onclose = (event) => {
      if (!this.isIntentionalDisconnect && this.reconnectAttempts < this.maxReconnectAttempts) {
        const backoff = Math.min(1000 * Math.pow(2, this.reconnectAttempts), 10000);
        this.reconnectAttempts++;
        this.reconnectTimeout = window.setTimeout(() => this.connect(), backoff);
      } else {
        this.options.onClose?.(event.code, event.reason, event.wasClean);
      }
    };
  }

  sendAudioChunk(pcmBuffer: ArrayBuffer) {
    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      this.socket.send(pcmBuffer);
    }
  }

  sendControlMessage(message: ControlMessage) {
    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify(message));
    }
  }

  disconnect() {
    this.isIntentionalDisconnect = true;
    if (this.reconnectTimeout) {
      clearTimeout(this.reconnectTimeout);
      this.reconnectTimeout = null;
    }
    if (this.socket) {
      this.socket.close();
      this.socket = null;
    }
  }
}
