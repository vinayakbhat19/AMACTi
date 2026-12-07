import os
from typing import Optional
from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    APP_NAME: str = "AMACTI - Autonomous Multi-Agent Cyber Threat Intelligence"
    APP_VERSION: str = "1.0.0"
    APP_ENV: str = "development"
    DEBUG: bool = True
    PORT: int = 8000
    HOST: str = "0.0.0.0"

    # LLM Configuration (Google Gemini as Primary, Local LLM as Fallback, Optional OpenRouter)
    GEMINI_API_KEY: Optional[str] = None
    GEMINI_MODEL: str = "gemini-2.5-flash"
    OPENROUTER_API_KEY: Optional[str] = None
    OPENROUTER_MODEL: str = "google/gemini-2.5-flash"
    OPENROUTER_BASE_URL: str = "https://openrouter.ai/api/v1"
    LOCAL_LLM_URL: str = "http://127.0.0.1:11434/v1"
    LOCAL_LLM_MODEL: str = "llama3.1:8b"
    MODEL_GATEWAY_MODE: str = "auto"  # 'auto', 'gemini', 'openrouter', 'local_llm', 'heuristic'
    OPENAI_API_KEY: Optional[str] = None
    OPENAI_MODEL: str = "gpt-4o"
    VIRUSTOTAL_API_KEY: Optional[str] = None
    SHODAN_API_KEY: Optional[str] = None
    ABUSEIPDB_API_KEY: Optional[str] = None

    # Database
    DATABASE_URL: str = "sqlite:///./amacti.db"

    # Neo4j Graph DB
    NEO4J_URI: str = "bolt://localhost:7687"
    NEO4J_USER: str = "neo4j"
    NEO4J_PASSWORD: str = "amacti123"

    # Browser automation & live public internet tool flags
    # Default False for safety & offline tests; enable in .env for live isolated captures & RDAP/DoH lookups
    ENABLE_PLAYWRIGHT: bool = False
    PLAYWRIGHT_ISOLATED_SANDBOX_ENABLED: bool = False
    PLAYWRIGHT_ISOLATED_WORKER_SUBPROCESS: bool = True
    ENABLE_LIVE_INTERNET_TOOLS: bool = False
    HEADLESS_BROWSER: bool = True

    # Authentication for REST and WebSocket endpoints (fail-closed when unset)
    AMACTI_API_TOKEN: Optional[str] = None
    AMACTI_ADMIN_TOKEN: Optional[str] = None
    AMACTI_AUTH_TOKENS: Optional[str] = None  # Comma-separated token:user_id:role entries

    # CORS and rate limiting
    CORS_ALLOWED_ORIGINS: str = "http://localhost:3000,http://127.0.0.1:3000"
    RATE_LIMIT_API_PER_MIN: int = 60
    RATE_LIMIT_INVESTIGATE_PER_MIN: int = 10
    RATE_LIMIT_WINDOW_SECONDS: int = 60

    # Orchestrator concurrency & deadlines
    MAX_CONCURRENT_WORKERS: int = 4
    TOOL_TIMEOUT_SECONDS: float = 15.0
    INVESTIGATION_TIMEOUT_SECONDS: float = 45.0

    # Optional Observability Export (Prometheus, Grafana, Langfuse)
    ENABLE_PROMETHEUS_METRICS: bool = True
    ENABLE_LANGFUSE_EXPORT: bool = False
    LANGFUSE_HOST: Optional[str] = None
    LANGFUSE_PUBLIC_KEY: Optional[str] = None
    LANGFUSE_SECRET_KEY: Optional[str] = None
    GRAFANA_DASHBOARD_URL: Optional[str] = None

settings = Settings()
