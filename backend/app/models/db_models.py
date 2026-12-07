import json
from datetime import datetime, timezone
from sqlalchemy import Column, String, Integer, Float, Text, Boolean, DateTime, JSON, ForeignKey
from sqlalchemy.orm import relationship
from backend.app.database import Base


def _utc_now() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


class InvestigationDB(Base):
    __tablename__ = "investigations"

    id = Column(String(64), primary_key=True, index=True)
    owner_id = Column(String(64), nullable=True, index=True)
    target_url = Column(Text, nullable=False, index=True)
    domain = Column(String(255), nullable=False, index=True)
    created_at = Column(DateTime, default=_utc_now, nullable=False)
    overall_verdict = Column(String(32), nullable=False)
    risk_score = Column(Integer, nullable=False)
    risk_tier = Column(String(32), nullable=False)
    confidence = Column(Float, nullable=False)
    summary = Column(Text, nullable=True)
    targeted_brand = Column(String(128), nullable=True)
    report_data = Column(JSON, nullable=False)

    feedbacks = relationship("AnalystFeedbackDB", back_populates="investigation", cascade="all, delete-orphan")

class AnalystFeedbackDB(Base):
    __tablename__ = "analyst_feedbacks"

    id = Column(Integer, primary_key=True, autoincrement=True)
    investigation_id = Column(String(64), ForeignKey("investigations.id"), nullable=False, index=True)
    owner_id = Column(String(64), nullable=True, index=True)
    actual_verdict = Column(String(32), nullable=False)
    analyst_notes = Column(Text, nullable=True)
    is_false_positive = Column(Boolean, default=False)
    created_at = Column(DateTime, default=_utc_now, nullable=False)

    investigation = relationship("InvestigationDB", back_populates="feedbacks")

class IndiaCtiDatasetDB(Base):
    __tablename__ = "india_cti_dataset"

    id = Column(Integer, primary_key=True, autoincrement=True)
    sample_id = Column(String(64), nullable=True, index=True)
    url = Column(Text, nullable=False, index=True)
    domain = Column(String(255), nullable=False)
    label = Column(String(32), nullable=False)  # MALICIOUS / BENIGN
    category = Column(String(64), nullable=False) # BANKING, UPI, GOVT, TELECOM, ECOMMERCE_LOGISTICS
    targeted_entity = Column(String(128), nullable=True)
    split = Column(String(16), default="train", nullable=False) # train / test
    description = Column(Text, nullable=True)
    features = Column(JSON, nullable=True)
    created_at = Column(DateTime, default=_utc_now, nullable=False)


class InvestigationTraceDB(Base):
    __tablename__ = "investigation_traces"

    investigation_id = Column(String(64), primary_key=True, index=True)
    owner_id = Column(String(64), nullable=True, index=True)
    correlation_id = Column(String(128), nullable=False, index=True)
    replay_case_id = Column(String(64), nullable=True, index=True)
    activity_mode = Column(String(24), default="live", nullable=False)
    overall_verdict = Column(String(32), nullable=False)
    risk_score = Column(Integer, nullable=False)
    report_saved = Column(Boolean, default=True, nullable=False)
    trace_saved = Column(Boolean, default=True, nullable=False)
    persistence_error = Column(Text, nullable=True)
    trace_data = Column(JSON, nullable=False)
    created_at = Column(DateTime, default=_utc_now, nullable=False)
