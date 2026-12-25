"""Flask application factory for the Stock Market Herding Detection API."""

from flask import Flask

from .data_store import DataStore
from .responses import error_response
from .routes import api_bp


def create_app() -> Flask:
    """Initialize Flask app, load precomputed datasets once, and register routes."""
    app = Flask(__name__)
    app.extensions["data_store"] = DataStore()
    app.register_blueprint(api_bp)

    @app.after_request
    def add_cors_headers(response):
        response.headers["Access-Control-Allow-Origin"] = "*"
        response.headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS"
        response.headers["Access-Control-Allow-Headers"] = "Content-Type"
        return response

    @app.errorhandler(404)
    def handle_not_found(_err):
        return error_response("Endpoint not found.", code="NOT_FOUND", status=404)

    @app.errorhandler(405)
    def handle_method_not_allowed(_err):
        return error_response("HTTP method not allowed.", code="METHOD_NOT_ALLOWED", status=405)

    @app.errorhandler(500)
    def handle_internal_error(_err):
        return error_response("Internal server error.", code="INTERNAL_ERROR", status=500)

    return app
