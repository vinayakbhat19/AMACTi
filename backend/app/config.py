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

    # LLM Configuration (Google Gemini as Primary, Local LLM as Fallback)
    GEMINI_API_KEY: Optional[str] = None
    GEMINI_MODEL: str = "gemini-2.5-flash"
    LOCAL_LLM_URL: str = "http://127.0.0.1:11434/v1"
    LOCAL_LLM_MODEL: str = "llama3.1:8b"
    MODEL_GATEWAY_MODE: str = "auto"  # 'auto', 'gemini', 'local_llm', 'heuristic'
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

    # Browser automation
    ENABLE_PLAYWRIGHT: bool = False
    HEADLESS_BROWSER: bool = True

settings = Settings()
