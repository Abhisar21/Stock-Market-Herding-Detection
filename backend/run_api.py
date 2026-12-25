"""Entry point to start the Flask API server."""

from backend.api import create_app
from backend.api.config import API_HOST, API_PORT

app = create_app()

if __name__ == "__main__":
    app.run(host=API_HOST, port=API_PORT, debug=False)
