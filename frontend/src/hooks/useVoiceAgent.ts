import { useState, useRef, useCallback, useEffect } from 'react';
import { nanoid } from 'nanoid';
import { useAudioRecorder } from './useAudioRecorder';
import { useAudioPlayer } from './useAudioPlayer';
import { VoiceWebSocketClient } from "../services/websocket";
import type { ControlMessage } from '../services/websocket';
import type { AgentStatus, TranscriptEntry, LatencyMetrics } from '../types/agent';

export interface UseVoiceAgentReturn {
  status: AgentStatus;
  transcript: TranscriptEntry[];
  metrics: LatencyMetrics;
  error: string | null;
  connect: () => void;
  disconnect: () => void;
  interrupt: () => void;
}

export function useVoiceAgent(wsUrl: string): UseVoiceAgentReturn {
  const [status, setStatus] = useState<AgentStatus>('idle');
  const [transcript, setTranscript] = useState<TranscriptEntry[]>([]);
  const [metrics, setMetrics] = useState<LatencyMetrics>({});
  const [error, setError] = useState<string | null>(null);

  const wsClientRef = useRef<VoiceWebSocketClient | null>(null);

  const { playChunk, clearQueue, stopPlayer } = useAudioPlayer();

  // Create stable callbacks for WS events
  const onAudioChunkReceived = useCallback((pcmBuffer: ArrayBuffer) => {
    // When audio starts arriving, we are speaking
    setStatus((prev) => (prev === 'thinking' ? 'speaking' : prev));
    playChunk(pcmBuffer);
  }, [playChunk]);

  const onControlMessageReceived = useCallback((message: ControlMessage) => {
    switch (message.type) {
      case 'server_vad_start':
        setStatus('listening');
        break;
      case 'server_vad_end':
        setStatus('thinking');
        setTranscript((prev) => {
          if (prev.length === 0) return prev;
          const last = prev[prev.length - 1];
          if (last.role === 'user' && last.isPartial) {
            return [...prev.slice(0, -1), { ...last, isPartial: false }];
          }
          return prev;
        });
        break;
      case 'interrupt_playback':
        clearQueue();
        setStatus('ready');
        break;
      case 'telemetry':
        if (message.metrics) {
          setMetrics((prev) => ({ ...prev, ...message.metrics }));
        }
        if (message.stage === 'asr' && message.text) {
          setTranscript((prev) => {
            const newText = message.text!;
            // Check if last entry is a partial user entry
            if (prev.length > 0) {
              const last = prev[prev.length - 1];
              if (last.role === 'user' && last.isPartial) {
                return [...prev.slice(0, -1), { ...last, text: newText }];
              }
            }
            // Otherwise, create a new user entry
            return [
              ...prev,
              {
                id: nanoid(),
                role: 'user',
                text: newText,
                timestamp: Date.now(),
                isPartial: true,
              },
            ];
          });
        }
        break;
      default:
        console.warn('Unknown control message:', message);
    }
  }, [clearQueue]);

  const onWsOpen = useCallback(() => {
    setStatus('ready');
    setError(null);
    // Start microphone when WS connects
    startRecording();
  }, []);

  const onWsClose = useCallback((code: number, reason: string, wasClean: boolean) => {
    setStatus('idle');
    if (!wasClean) {
      setError(`WebSocket closed abnormally: ${reason || code}`);
      setStatus('error');
    }
    stopRecording();
    stopPlayer();
  }, []);

  // Set up the WS client inside useEffect to capture stable refs
  useEffect(() => {
    wsClientRef.current = new VoiceWebSocketClient({
      url: wsUrl,
      onAudioChunkReceived,
      onControlMessageReceived,
      onOpen: onWsOpen,
      onClose: onWsClose,
    });
    return () => {
      wsClientRef.current?.disconnect();
    };
  }, [wsUrl, onAudioChunkReceived, onControlMessageReceived, onWsOpen, onWsClose]);

  // Handle outgoing audio
  const handleAudioData = useCallback((pcmBuffer: ArrayBuffer) => {
    wsClientRef.current?.sendAudioChunk(pcmBuffer);
  }, []);

  const { startRecording, stopRecording } = useAudioRecorder({
    onAudioData: handleAudioData,
  });

  const connect = useCallback(() => {
    setStatus('connecting');
    setError(null);
    wsClientRef.current?.connect();
  }, []);

  const disconnect = useCallback(() => {
    stopRecording();
    stopPlayer();
    wsClientRef.current?.disconnect();
    setStatus('idle');
    setTranscript([]);
    setMetrics({});
  }, [stopRecording, stopPlayer]);

  const interrupt = useCallback(() => {
    wsClientRef.current?.sendControlMessage({ type: 'client_interrupt' });
    clearQueue();
    setStatus('ready');
  }, [clearQueue]);

  return {
    status,
    transcript,
    metrics,
    error,
    connect,
    disconnect,
    interrupt,
  };
}
