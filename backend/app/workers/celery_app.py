from celery import Celery

from app.core.config import settings
from app.core.observability import configure_observability

configure_observability(service_name="dispatch-worker")

celery_app = Celery(
    "dispatch",
    broker=settings.REDIS_URL,
    backend=settings.REDIS_URL,
    include=["app.workers.tasks"],
)

celery_app.conf.update(
    task_serializer="json",
    result_serializer="json",
    accept_content=["json"],
    timezone="UTC",
    enable_utc=True,
    task_acks_late=True,
    worker_prefetch_multiplier=1,
    task_reject_on_worker_lost=True,
    task_always_eager=settings.CELERY_TASK_ALWAYS_EAGER,
    beat_schedule={
        "relay-outbox-events": {
            "task": "app.workers.tasks.relay_outbox_events_task",
            "schedule": 10.0,
        }
    },
)
