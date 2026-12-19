.PHONY: setup up down logs test

setup:
	@bash scripts/setup.sh

up:
	docker compose up -d --build

down:
	docker compose down

logs:
	docker compose logs -f backend worker

test:
	cd backend && uv run pytest -v
