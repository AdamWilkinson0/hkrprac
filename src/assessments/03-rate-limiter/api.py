from flask import Flask, jsonify, request

from rate_limiter import TokenBucketRateLimiter
from search import run_search
from exports import build_csv_export

app = Flask(__name__)

# Product requirement: 100 requests per minute per client, small bursts allowed.
limiter = TokenBucketRateLimiter(rate=100, capacity=100)


def client_key() -> str:
    forwarded = request.headers.get("X-Forwarded-For")
    if forwarded:
        return forwarded
    return request.remote_addr


@app.before_request
def enforce_rate_limit():
    if request.path == "/health":
        return None
    if not limiter.allow(client_key()):
        return jsonify(error="rate limit exceeded"), 429
    return None


@app.route("/health")
def health():
    return jsonify(status="ok")


@app.route("/api/search")
def search():
    query = request.args.get("q", "")
    return jsonify(results=run_search(query))


@app.route("/api/export", methods=["POST"])
def export():
    # Builds a CSV of up to 1M rows; takes ~20s of DB time.
    return build_csv_export(request.json)
