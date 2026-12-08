"""Same-origin static PWA and FastAPI service for a hosted web service."""
import os
from fastapi.staticfiles import StaticFiles
from server.app import app

app.mount('/', StaticFiles(directory=os.getenv('UNDERCITY_STATIC_DIR', '/app/dist'), html=True), name='frontend')
