import structlog
from sqlmodel import Session

from app.core.database import engine
from app.core.seed import seed_initial_data

logger = structlog.get_logger("dispatch.init")


def main() -> None:
    logger.info("seeding_initial_data_start")
    with Session(engine) as session:
        result = seed_initial_data(session)
    logger.info("seeding_initial_data_complete", **{k: str(v) for k, v in result.items()})


if __name__ == "__main__":
    main()
