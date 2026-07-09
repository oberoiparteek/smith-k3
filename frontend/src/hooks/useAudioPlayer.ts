import { useCallback, useRef } from 'react';

export function useAudioPlayer() {
  const audioContextRef = useRef<AudioContext | null>(null);
  const workletNodeRef = useRef<AudioWorkletNode | null>(null);
  const initPromiseRef = useRef<Promise<void> | null>(null);

  const initPlayer = useCallback(() => {
    if (!initPromiseRef.current) {
      initPromiseRef.current = (async () => {
        audioContextRef.current = new AudioContext({ sampleRate: 24000 });
        await audioContextRef.current.audioWorklet.addModule('/worklets/player-worklet.js');
        
        workletNodeRef.current = new AudioWorkletNode(audioContextRef.current, 'player-worklet', {
          outputChannelCount: [1]
        });
        workletNodeRef.current.connect(audioContextRef.current.destination);
      })();
    }
    return initPromiseRef.current;
  }, []);

  const playChunk = useCallback(async (pcmBuffer: ArrayBuffer) => {
    await initPlayer();
    
    // We expect backend to send 24kHz int16 PCM. The worklet converts it to float32.
    // If the browser forced a different sample rate, the worklet handles resampling.
    if (workletNodeRef.current) {
      workletNodeRef.current.port.postMessage(pcmBuffer, [pcmBuffer]);
    }
  }, [initPlayer]);

  const clearQueue = useCallback(() => {
    if (workletNodeRef.current) {
      workletNodeRef.current.port.postMessage({ type: 'clear' });
    }
  }, []);

  const stopPlayer = useCallback(() => {
    if (workletNodeRef.current) {
      workletNodeRef.current.disconnect();
      workletNodeRef.current = null;
    }
    if (audioContextRef.current) {
      audioContextRef.current.close();
      audioContextRef.current = null;
    }
    initPromiseRef.current = null;
  }, []);

  return { playChunk, clearQueue, stopPlayer };
}
