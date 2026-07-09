import numpy as np
import logging
import os

logger = logging.getLogger("v2v-backend")

class TTSSynthesizer:
    def __init__(self, sample_rate=24000):
        self.sample_rate = sample_rate
        self.kokoro = None
        self.mock_mode = False

        try:
            # Try to load kokoro-onnx if installed
            from kokoro_onnx import Kokoro
            
            # Look for model files in backend root or cache dir
            onnx_path = os.environ.get("SMITH_TTS_ONNX_PATH", "kokoro-v0_19.onnx")
            voices_path = os.environ.get("SMITH_TTS_VOICES_PATH", "voices.json")
            
            if os.path.exists(onnx_path) and os.path.exists(voices_path):
                self.kokoro = Kokoro(onnx_path, voices_path)
                logger.info("Successfully loaded Kokoro ONNX model")
            else:
                logger.warning(
                    f"Kokoro ONNX model/voices not found at '{onnx_path}' or '{voices_path}'. "
                    "Operating in mock tone mode. To enable real TTS, download model weights."
                )
                self.mock_mode = True
        except Exception as e:
            logger.warning(f"Could not load kokoro-onnx library: {e}. Falling back to mock tone mode.")
            self.mock_mode = True

    def synthesize(self, text: str) -> bytes:
        """
        Synthesizes text to 16-bit Mono PCM bytes at the target sample rate.
        """
        if not text:
            return b""

        if self.mock_mode:
            return self._synthesize_mock_tone(text)

        try:
            # Create audio using Kokoro (af_bella is a standard female English voice)
            # af_bella is typically inside voices.json
            samples, rate = self.kokoro.create(text, voice="af_bella", speed=1.0)
            
            # Resample on-the-fly if Kokoro's native rate doesn't match target rate
            # Kokoro natively outputs at 24000Hz
            if rate != self.sample_rate:
                # Simple linear interpolation resampling
                duration = len(samples) / rate
                num_target_samples = int(duration * self.sample_rate)
                samples = np.interp(
                    np.linspace(0, len(samples), num_target_samples),
                    np.arange(len(samples)),
                    samples
                )

            # Convert normalized float32 (-1.0 to 1.0) to int16 PCM
            audio_int16 = (samples * 32767.0).astype(np.int16)
            return audio_int16.tobytes()

        except Exception as e:
            logger.error(f"TTS synthesis exception: {e}. Falling back to mock tone.")
            return self._synthesize_mock_tone(text)

    def _synthesize_mock_tone(self, text: str) -> bytes:
        # Generate a sine tone scaled by the sentence length to simulate speaking duration
        duration_sec = max(0.4, min(3.0, len(text) * 0.05))
        num_samples = int(self.sample_rate * duration_sec)
        
        # We can alternate pitch slightly per clause to sound dynamically different
        pitch = 300 + (len(text) % 5) * 50
        
        t = np.linspace(0, duration_sec, num_samples, endpoint=False)
        # Create a simple envelope to prevent starting/ending clicks
        envelope = np.sin(np.pi * np.linspace(0, 1, num_samples))
        
        tone = np.sin(2 * np.pi * pitch * t) * 32767.0 * envelope * 0.5
        return tone.astype(np.int16).tobytes()
