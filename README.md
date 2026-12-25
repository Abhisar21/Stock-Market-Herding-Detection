# Stock Market Herding Behavior Detector (S&P 500)

A full-stack quantitative finance and machine learning web application that analyzes historical S&P 500 daily stock returns (`2000–2026`), measures cross-sectional return dispersion (`CSAD` and `CSSD`), tests for market-wide herding using the Chang, Cheng, and Khorana (2000) nonlinear regression, groups trading days into unsupervised dispersion regimes (`K-Means` and `GMM`), analyzes volume/liquidity proxies and return correlation networks, provides SHAP regime-probability attributions, and includes a Google Gemini–powered AI Market Research Assistant with controlled tool calling.

---

## Project Architecture & Modules

```text
dataset/
  sp500_companies.csv        # 503 S&P 500 companies & 11 GICS sectors (excluded from Git)
  sp500_stocks.csv           # 2,931,639 daily OHLCV rows for 502 symbols (excluded from Git)

backend/
  pipeline/
    run_pipeline.py          # Module 1: Returns, CSAD, CSSD, sector dispersion, full-sample CCK OLS
    liquidity.py             # Volume & Liquidity: Dollar Volume, Amihud ILLIQ, log-volume dispersion, intraday range
  processed/                 # Precomputed Module 1 & liquidity outputs (CSVs excluded from Git)
  ml/
    run_module2.py           # Module 2: Causal features, K-Means/GMM clustering, 252d rolling HAC herding
    graph_metrics.py         # Graph Analytics: 60d rolling Pearson correlation networks (step=5d, |r|>=0.50)
    explainability.py        # SHAP Explainability: KernelExplainer on GMM regime probabilities
  artifacts/                 # Saved joblib models, features, predictions, graph & SHAP outputs
  api/                       # Flask REST API (/api/*) with startup-only DataStore
  ai/                        # Gemini AI Market Research Assistant (9 read-only tools, prompt, 36-case eval)
  run_api.py                 # Flask server entry point (http://127.0.0.1:5001)
  requirements.txt           # Python dependencies
  .env.example               # Backend environment variable template

frontend/
  src/lib/api.ts             # Centralized TypeScript API client
  src/app/                   # Next.js 16 App Router pages (Dashboard, Herding, Market, Dispersion, Sectors,
                             # Volume & Liquidity, Historical Events, SHAP, Graph, AI Analyst, System Status)
  package.json               # Node.js dependencies
  .env.example               # Frontend environment variable template
```

### Implemented Modules
1. **Statistical Processing & CCK Herding Analysis (`backend/pipeline/run_pipeline.py`):** Computes daily simple returns from `close`, equal-weighted market returns $R_m(t)$, $\text{CSAD}(t)$, sample $\text{CSSD}(t)$, sector-level dispersion across 11 GICS sectors, and the full-sample Chang–Cheng–Khorana (2000) OLS regression with `HC3` standard errors.
2. **ML Dispersion Regime Detection & Rolling Herding (`backend/ml/run_module2.py`):** Engineers 11 causal features (20-day rolling windows + cross-sector summaries), fits `StandardScaler`, `KMeans(n_clusters=3)` (primary), and `GaussianMixture(n_components=3)` (comparison) strictly on the chronological 80% training split (`2000-02-01` to `2021-04-27`), evaluates on the 20% test split (`2021-04-28` to `2026-08-21`), and computes 252-day rolling CCK regressions with Newey–West HAC standard errors (`maxlags=4`).
3. **Volume & Liquidity Analysis (`backend/pipeline/liquidity.py`):** Computes daily market and sector Dollar Volume proxies (`Close × Volume`), Amihud (2002) illiquidity proxies (`|Daily Return| / Dollar Volume`, excluding `6,492` zero-volume rows and initial `NaN` returns), `log(1 + volume)` dispersion (`Std` and `MAD`), and intraday range proxies (`(High - Low) / Close`).
4. **Graph Analytics (`backend/ml/graph_metrics.py`):** Builds `1,329` rolling 60-trading-day Pearson correlation networks (`2000-03-29` to `2026-08-21`, stepped every 5 trading days) with undirected edges where $|r| \ge 0.50$, computing full-network density, degree, clustering coefficient, and largest connected component %, plus top-25 connected stock subgraphs.
5. **SHAP Explainability (`backend/ml/explainability.py`):** Runs `shap.KernelExplainer` (`nsamples=2048`) on the trained GMM's ordered regime probabilities using a stratified `90`-row training background and `121` held-out test observations (`2021-05-12` to `2026-08-21`).
6. **Flask REST API (`backend/api/`):** Serves 15 endpoints (`/api/health`, `/api/overview`, `/api/dashboard`, `/api/market`, `/api/dispersion`, `/api/sectors`, `/api/herding`, `/api/events`, `/api/models`, `/api/regimes`, `/api/liquidity`, `/api/graph`, `/api/explainability`, `/api/ai/status`, `/api/ai/chat`) from precomputed startup-loaded `DataStore` tables.
7. **Next.js Frontend (`frontend/`):** Interactive dark-mode analytics dashboard built with Next.js 16, React 19, TypeScript, Tailwind CSS 4, and Recharts, including date/sector filters, interactive network SVG inspection, SHAP breakdowns, and `/ai-analyst`.
8. **Gemini AI Market Research Assistant (`backend/ai/`):** Integrates Google Gemini via the official `google-genai` SDK (`gemini-3.5-flash-lite` default) with manual function calling across 9 controlled, read-only `DataStore` tools, strict argument validation, history sanitization (`10` messages max), message length limits (`1,500` chars), tool-call limits (`5` per turn), and per-IP rate limiting (`20 req / 60s`).
9. **QA & Evaluation (`backend/ai/eval_assistant.py`):** 36-question evaluation suite across 6 categories with separated `--mode mock` (offline tool-registry & mock orchestration) and `--mode live` (live Gemini API + safety guardrail checks).

---

## Dataset Coverage

- **`dataset/sp500_stocks.csv`:** `2,931,639` daily rows (`date`, `open`, `high`, `low`, `close`, `volume`, `symbol`) covering `502` S&P 500 symbols from `2000-01-03` to `2026-08-21` (`6,699` trading dates; `6,698` return dates).
- **`dataset/sp500_companies.csv`:** `503` company metadata rows across `11` GICS sectors (`VZ` is present in company metadata only).

---

## Installation & Setup (Fresh Clone)

> **Important:** Raw CSV datasets (`dataset/*.csv`), large processed CSVs (`backend/processed/*.csv`, `backend/artifacts/*.csv`), trained model binaries (`backend/artifacts/*.joblib`), and `backend/artifacts/graph_snapshots.json` (`32 MB`) are excluded from Git. A fresh clone cannot run the Flask API until the datasets are placed locally and the batch pipelines are executed.

### Prerequisites
- **Python:** `3.13+`
- **Node.js:** `20+` (tested on `v22.19.0` / `npm 10.9.3`)

### 1. Install Dependencies
```bash
# Backend Python dependencies
python3 -m pip install -r backend/requirements.txt

# Frontend Node.js dependencies
cd frontend
npm install
cd ..
```

### 2. Place Raw Datasets & Regenerate Processed Data / Models
Place `sp500_stocks.csv` and `sp500_companies.csv` inside `dataset/`, then run the offline pipelines in order from the repository root:

```bash
# 1. Module 1: Returns, CSAD, CSSD, sector dispersion & CCK regression
python3 -m backend.pipeline.run_pipeline

# 2. Volume & Liquidity proxies
python3 -m backend.pipeline.liquidity

# 3. Module 2: Feature engineering, K-Means/GMM models & 252d rolling HAC herding
python3 -m backend.ml.run_module2

# 4. Graph Analytics: 60d rolling correlation networks & 25-stock snapshots
python3 -m backend.ml.graph_metrics

# 5. SHAP Explainability: KernelExplainer on GMM probabilities
python3 -m backend.ml.explainability
```

### 3. Configure Environment Variables

**Backend (`backend/.env` or shell exports — optional for core analytics, required for `/ai-analyst`):**
```bash
cp backend/.env.example backend/.env
```
Set your Google AI Studio key in your shell (never commit `.env` or expose keys in frontend variables):
```bash
export LLM_PROVIDER=gemini
export GEMINI_MODEL=gemini-3.5-flash-lite
export GEMINI_API_KEY="your-google-ai-studio-api-key"
```

**Frontend (`frontend/.env.local`):**
```bash
cp frontend/.env.example frontend/.env.local
# Default: NEXT_PUBLIC_API_BASE_URL=http://127.0.0.1:5001
```

### 4. Start the Application

**Terminal 1 — Flask Backend:**
```bash
python3 -m backend.run_api
# Runs on http://127.0.0.1:5001 (see backend/README.md for API docs)
```

**Terminal 2 — Next.js Frontend:**
```bash
cd frontend
npm run dev
# Runs on http://localhost:3000
```

---

## AI Assistant Evaluation

The 36-question evaluation suite in `backend/ai/eval_questions.json` supports two distinct modes:

```bash
# Offline deterministic tool-registry & mock orchestration check (no API key or network call)
python3 -m backend.ai.eval_assistant --mode mock

# Live Gemini evaluation (requires GEMINI_API_KEY; consumes API quota)
python3 -m backend.ai.eval_assistant --mode live
```

---

## Methodology & Known Limitations

- **Historical Data Only:** Analysis uses historical daily data (`2000–2026`), not real-time market feeds.
- **Survivorship Bias:** Current S&P 500 constituents are backfilled to `2000` rather than using point-in-time historical index membership.
- **Equal-Weighted Proxy & Raw Close:** `R_m(t)` is an equal-weighted mean across available stocks (not the market-cap-weighted S&P 500 index), and returns use raw `close` because `adj_close` is absent.
- **Unavailable Fields:** `shares_outstanding`, `market_cap`, `bid`, and `ask` are absent; therefore, Dollar Volume, Amihud Illiquidity, and Intraday Range are **proxies** rather than true share turnover or bid-ask spreads.
- **Herding vs. Dispersion:** Statistical herding in the CCK model requires **both** $\gamma_2 < 0$ **and** $p < 0.05$ (full-sample HC3 $\gamma_2 = +0.628738, p = 0.0749$ shows no herding; `28 / 6,447` rolling 252-day HAC windows are significant). K-Means/GMM labels and `>= 95th` percentile historical events measure **return dispersion**, not confirmed herding.
- **SHAP & Correlation Graphs:** SHAP values explain how features shift GMM dispersion-regime probabilities (not economic causation), and Pearson correlation networks measure return co-movement (not investor herding or ownership).
- **Prototype Auth & Admin Shell:** `/login` and `/(admin)/*` routes are UI shells without authentication or database persistence.

> **Disclaimer:** This project is an academic research and portfolio analysis tool. It does not provide financial or investment advice.
