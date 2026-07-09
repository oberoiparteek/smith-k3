import time

class LatencyTracker:
    def __init__(self):
        self.reset()

    def reset(self):
        self.turn_start = None
        self.audio_received = None
        self.asr_done = None
        
        self.llm_start = None
        self.llm_first_token = None
        
        self.tts_start = None
        self.tts_done = None

    def start_turn(self):
        """Called when user starts speaking (first raw PCM packet detected by VAD)."""
        self.reset()
        self.turn_start = time.time()

    def mark_audio_received(self):
        """Called when user stops speaking (VAD triggers speech_end)."""
        self.audio_received = time.time()

    def mark_asr_done(self):
        """Called when Whisper transcription finishes."""
        self.asr_done = time.time()

    def start_llm(self):
        """Called when consolidated prompt is pushed to LLM queue."""
        self.llm_start = time.time()

    def mark_llm_first_token(self):
        """Called when the first streamed token arrives from LLM."""
        if self.llm_first_token is None:
            self.llm_first_token = time.time()

    def start_tts(self):
        """Called when TTS synthesis of a clause starts."""
        self.tts_start = time.time()

    def mark_tts_done(self):
        """Called when TTS synthesis completes."""
        self.tts_done = time.time()

    def get_telemetry_dict(self) -> dict:
        """
        Calculates latencies in milliseconds.
        """
        metrics = {}
        
        # Audio input processing and transcription delay
        if self.audio_received and self.asr_done:
            metrics["audioInToAsrMs"] = int((self.asr_done - self.audio_received) * 1000)
            
        # LLM Time-to-First-Token
        if self.llm_start and self.llm_first_token:
            metrics["llmTtftMs"] = int((self.llm_first_token - self.llm_start) * 1000)
            
        # TTS synthesis generation latency
        if self.tts_start and self.tts_done:
            metrics["ttsChunkMs"] = int((self.tts_done - self.tts_start) * 1000)
            
        # Total conversational round trip (User speech end -> TTS audio sent)
        if self.audio_received and self.tts_done:
            metrics["totalRoundTripMs"] = int((self.tts_done - self.audio_received) * 1000)
            
        return metrics
