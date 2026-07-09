from pydantic_settings import BaseSettings
from typing import Optional

class Settings(BaseSettings):
    # Audio settings
    input_sample_rate: int = 16000
    output_sample_rate: int = 24000

    # VAD settings
    vad_threshold: float = 0.5

    # ASR settings
    asr_model_size: str = "base.en"
    asr_device: str = "auto"  # "cpu", "cuda", or "auto"

    # LLM settings
    # If endpoint_url is empty, it operates in smart mock mode
    llm_endpoint_url: Optional[str] = ""
    llm_model_id: str = "meta-llama/Llama-3.1-8B-Instruct"
    llm_api_key: Optional[str] = ""
    llm_system_prompt: str = "You are a helpful, extremely brief, low-latency voice assistant. Keep answers to 1-2 sentences max."

    # Security settings for Public Spaces (WebSocket auth via query params)
    api_token: Optional[str] = ""

    # TTS settings
    # Can be "kokoro" or "mock" (fallback)
    tts_model: str = "kokoro"

    class Config:
        env_file = ".env"
        env_prefix = "SMITH_"
        extra = "ignore"

settings = Settings()
