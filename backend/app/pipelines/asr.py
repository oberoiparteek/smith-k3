import numpy as np
import logging
import io

logger = logging.getLogger("v2v-backend")

class ASRProcessor:
    def __init__(self, model_size="base.en", device="auto"):
        self.model_size = model_size
        self.device = device
        self.model = None
        self.mock_mode = False

        try:
            from faster_whisper import WhisperModel
            # For CPU, float16 is often not supported. Let's use int8 or float32 if device is cpu.
            # "auto" will select GPU if available.
            import torch
            if device == "auto":
                actual_device = "cuda" if torch.cuda.is_available() else "cpu"
            else:
                actual_device = device

            compute_type = "float16" if actual_device == "cuda" else "int8"
            
            logger.info(f"Loading Faster-Whisper model {model_size} on {actual_device} ({compute_type})...")
            self.model = WhisperModel(model_size, device=actual_device, compute_type=compute_type)
            logger.info("Successfully loaded Faster-Whisper model")
        except Exception as e:
            logger.warning(f"Could not load Faster-Whisper: {e}. Falling back to mock mode.")
            self.mock_mode = True

    def transcribe(self, pcm_bytes: bytes, sample_rate=16000) -> str:
        """
        Transcribes raw 16-bit Mono PCM bytes.
        """
        if not pcm_bytes:
            return ""

        if self.mock_mode:
            # Return a mock transcription for testing
            return "Hello, this is a placeholder transcription."

        try:
            # Convert raw int16 PCM bytes to float32 numpy array normalized to [-1.0, 1.0]
            audio_np = np.frombuffer(pcm_bytes, dtype=np.int16).astype(np.float32) / 32768.0
            
            # Run faster-whisper transcription
            # beam_size=1 is faster for real-time
            segments, info = self.model.transcribe(
                audio_np, 
                beam_size=1,
                language="en",
                condition_on_previous_text=False
            )
            
            transcribed_text = " ".join(seg.text for seg in segments).strip()
            return transcribed_text
        except Exception as e:
            logger.error(f"ASR transcription exception: {e}")
            return "ASR error."
