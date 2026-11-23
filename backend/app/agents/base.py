import time
import logging
from abc import ABC, abstractmethod
from typing import Dict, Any
from backend.app.models.schemas import AgentEvidence

logger = logging.getLogger("amacti.agents")

class BaseAgent(ABC):
    def __init__(self, agent_id: str, agent_name: str):
        self.agent_id = agent_id
        self.agent_name = agent_name
        self.logger = logging.getLogger(f"amacti.agents.{agent_id}")

    async def run(self, target_url: str, domain: str, context: Dict[str, Any] = None) -> AgentEvidence:
        context = context or {}
        start_time = time.time()
        try:
            evidence = await self.analyze(target_url, domain, context)
            evidence.execution_time_ms = round((time.time() - start_time) * 1000, 2)
            return evidence
        except Exception as e:
            self.logger.error(f"Error in {self.agent_name}: {e}", exc_info=True)
            return AgentEvidence(
                agent_id=self.agent_id,
                agent_name=self.agent_name,
                verdict="SUSPICIOUS",
                risk_score=0.5,
                confidence=0.3,
                findings=[f"Agent execution encountered exception: {str(e)}"],
                raw_metrics={"error": str(e)},
                execution_time_ms=round((time.time() - start_time) * 1000, 2)
            )

    @abstractmethod
    async def analyze(self, target_url: str, domain: str, context: Dict[str, Any]) -> AgentEvidence:
        pass
