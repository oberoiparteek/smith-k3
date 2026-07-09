import { useCallback, useRef, useEffect } from 'react';

interface UseAudioRecorderProps {
  onAudioData: (pcmBuffer: ArrayBuffer) => void;
}

export function useAudioRecorder({ onAudioData }: UseAudioRecorderProps) {
  const audioContextRef = useRef<AudioContext | null>(null);
  const workletNodeRef = useRef<AudioWorkletNode | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const sourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const onAudioDataRef = useRef(onAudioData);

  useEffect(() => {
    onAudioDataRef.current = onAudioData;
  }, [onAudioData]);

  const startRecording = useCallback(async () => {
    if (audioContextRef.current) return;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });

      mediaStreamRef.current = stream;
      audioContextRef.current = new AudioContext();
      
      await audioContextRef.current.audioWorklet.addModule('/worklets/recorder-worklet.js');

      sourceNodeRef.current = audioContextRef.current.createMediaStreamSource(stream);
      workletNodeRef.current = new AudioWorkletNode(audioContextRef.current, 'recorder-worklet', {
        processorOptions: { targetSampleRate: 16000 }
      });

      workletNodeRef.current.port.onmessage = (event) => {
        onAudioDataRef.current(event.data);
      };

      sourceNodeRef.current.connect(workletNodeRef.current);
    } catch (e) {
      console.error('Failed to start recording', e);
      stopRecording();
    }
  }, []);

  const stopRecording = useCallback(() => {
    if (workletNodeRef.current) {
      workletNodeRef.current.disconnect();
      workletNodeRef.current = null;
    }
    if (sourceNodeRef.current) {
      sourceNodeRef.current.disconnect();
      sourceNodeRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    if (audioContextRef.current) {
      audioContextRef.current.close();
      audioContextRef.current = null;
    }
  }, []);

  return { startRecording, stopRecording };
}
