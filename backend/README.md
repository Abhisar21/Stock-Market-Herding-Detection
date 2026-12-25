# Stock Market Herding Detection — Backend API

Flask REST API serving precomputed Module 1 (CSAD/CSSD & Chang–Cheng–Khorana regression) and Module 2 (K-Means/GMM dispersion regimes & 252-day rolling Newey–West HAC herding) outputs.

All required datasets are loaded once at application startup into memory. No raw stock-level CSV (`daily_stock_returns.csv`) is exposed, and no models are retrained during requests.

---

## Starting the Backend

From the workspace root (`ML_project/`):

```bash
python3 -m backend.run_api
```

By default the server listens on `http://127.0.0.1:5001`. Override via environment variables:

```bash
API_HOST=127.0.0.1 API_PORT=5001 python3 -m backend.run_api
```

---

## Response Format

All endpoints return a consistent JSON envelope:

- **Success (`200 OK`)**:
```json
{
  "status": "ok",
  "data": { ... },
  "meta": { ... }
}
```

- **Error (`400`, `404`, `405`, `500`)**:
```json
{
  "status": "error",
  "error": {
    "code": "INVALID_DATE_PARAMETER",
    "message": "Invalid 'start_date' format '2020-99-01'. Expected YYYY-MM-DD."
  }
}
```

---

## Endpoints

| Method | Path | Query Parameters | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | — | API status and loaded dataset row counts / date coverage. |
| `GET` | `/api/overview` | — | Dataset summary, full-sample herding test, and model overview. |
| `GET` | `/api/dashboard` | — | Latest market metrics, latest K-Means/GMM regime, latest rolling herding window, and 30-day trend. |
| `GET` | `/api/market` | `start_date`, `end_date` | Daily equal-weighted market return, CSAD, and CSSD. |
| `GET` | `/api/dispersion` | `start_date`, `end_date` | Daily CSAD and CSSD history joined with K-Means dispersion-regime labels. |
| `GET` | `/api/sectors` | `start_date`, `end_date`, `sector` | Sector-level daily return, CSAD, and CSSD across 11 GICS sectors. |
| `GET` | `/api/herding` | `start_date`, `end_date` | Full-sample regression + 252-day rolling Newey–West HAC herding results (`gamma2 < 0` and `p < 0.05`). |
| `GET` | `/api/events` | `start_date`, `end_date`, `percentile` (default `95`) | Dates where daily CSAD meets/exceeds the percentile threshold (high-dispersion events, not confirmed herding). |
| `GET` | `/api/models` | — | K-Means (primary) and GMM (comparison) evaluation metrics, split dates, and feature metadata. |
| `GET` | `/api/regimes` | `start_date`, `end_date`, `model` (`all`, `kmeans`, `gmm`) | Historical K-Means and GMM dispersion-regime predictions. |

---

## Example Requests & Responses

### Health Check
```bash
curl "http://127.0.0.1:5001/api/health"
```
```json
{
  "status": "ok",
  "data": {
    "service": "Stock Market Herding Detection API",
    "healthy": true,
    "all_sources_loaded": true,
    "datasets": {
      "daily_market_metrics_rows": 6698,
      "sector_dispersion_rows": 73678,
      "features_rows": 6679,
      "regime_predictions_rows": 6679,
      "rolling_herding_rows": 6447
    }
  }
}
```

### Market Data with Date Filter
```bash
curl "http://127.0.0.1:5001/api/market?start_date=2020-03-13&end_date=2020-03-17"
```
```json
{
  "status": "ok",
  "data": [
    {
      "date": "2020-03-16",
      "n_stocks": 482,
      "market_return": -0.12766,
      "csad": 0.04564,
      "cssd": 0.059678
    }
  ],
  "meta": {
    "count": 3,
    "start_date": "2020-03-13",
    "end_date": "2020-03-17",
    "market_return_proxy": "equal-weighted across available stocks"
  }
}
```

### Sector Analysis Filter
```bash
curl "http://127.0.0.1:5001/api/sectors?start_date=2020-03-16&end_date=2020-03-16&sector=Information%20Technology"
```

### Rolling Herding Monitor
```bash
curl "http://127.0.0.1:5001/api/herding?start_date=2020-03-01&end_date=2020-03-31"
```
