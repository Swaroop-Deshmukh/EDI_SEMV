.PHONY: demo-reset test test-e2e lint typecheck check run-backend run-frontend

demo-reset:
	python scripts/demo_reset.py

test:
	pytest

lint:
	ruff check
	ruff format --check .
	cd frontend && npm run lint

typecheck:
	mypy backend
	cd frontend && npx tsc --noEmit

run-backend:
	python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000 --reload

run-frontend:
	cd frontend && npm run dev

test-e2e:
	cd frontend && npx playwright test

# Full quality gate: run before committing.
check: lint typecheck test
	cd frontend && npm run build
