# pytest runs this file before any test.
#
# These fake settings replace the ones in .env, so tests can never touch the
# real database. They must be set BEFORE anything from app is imported.

import os

os.environ["SUPABASE_PROJECT_URL"] = "https://test.supabase.co"
os.environ["SUPABASE_PUBLISHABLE_KEY"] = "test-key"
os.environ["SUPABASE_DIRECT_CONNECTION_STRING"] = "postgresql://test:test@127.0.0.1:1/test"
os.environ["ALLOWED_CORS_ORIGINS"] = "http://localhost:5173"
os.environ["HOUSE_AGENT_KEY"] = "test-house-agent-key"
os.environ["GROQ_API_KEY"] = "test-groq-key"
os.environ["HOUSE_AGENT_DAILY_LIMIT"] = "1"
