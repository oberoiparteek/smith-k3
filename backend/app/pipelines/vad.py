import numpy as np
import torch
import logging

logger = logging.getLogger("v2v-backend")

class VADProcessor:
    def __init__(self, threshold=0.5, sample_rate=16000):
        self.threshold = threshold
        self.sample_rate = sample_rate
        self.model = None
        self.mock_mode = False
        
        try:
            # Try to load Silero VAD model via torch hub
            # Set trust_repo=True to allow loading the hubconf.py
            self.model, utils = torch.hub.load(
                repo_or_dir='snakers4/silero-vad',
                model='silero_vad',
                trust_repo=True,
                verbose=False
            )
            # Put model in eval mode
            self.model.eval()
            logger.info("Successfully loaded Silero VAD model")
        except Exception as e:
            logger.warning(f"Could not load Silero VAD model: {e}. Falling back to energy-threshold mock mode.")
            self.mock_mode = True

    def process_chunk(self, pcm_bytes: bytes) -> bool:
        """
        Processes a raw 16-bit Mono PCM chunk.
        Returns True if speech is detected (active), False otherwise.
        """
        if not pcm_bytes:
            return False

        # Convert bytes to numpy int16 array
        audio_np = np.frombuffer(pcm_bytes, dtype=np.int16)

        if self.mock_mode:
            # Simple RMS energy VAD fallback when torch.hub/model load fails
            if len(audio_np) == 0:
                return False
            rms = np.sqrt(np.mean(audio_np.astype(np.float32) ** 2))
            return rms > 300.0 # Arbitrary energy threshold for voice detection

        try:
            # Silero expects float32 normalized tensor
            audio_float = audio_np.astype(np.float32) / 32768.0
            
            # Ensure tensor has a 1D shape (samples,) or 2D (1, samples)
            tensor = torch.from_numpy(audio_float)
            
            # Run inference
            with torch.no_grad():
                speech_prob = self.model(tensor, self.sample_rate).item()
            
            return speech_prob > self.threshold
        except Exception as e:
            logger.error(f"VAD processing exception: {e}. Falling back to energy check.")
            # Fallback to energy check if shape or tensor conversion fails
            rms = np.sqrt(np.mean(audio_np.astype(np.float32) ** 2))
            return rms > 300.0
