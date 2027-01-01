<div align="center">
  <h1>Aether AI</h1>
  <p>Ask questions about PDFs, check the supporting passages, and research the web in one conversation.</p>
  <a href="https://youtu.be/gGJkrIUmK8A"><img src="https://img.shields.io/badge/Watch_the_demo-YouTube-cc001f?style=for-the-badge&amp;logo=youtube&amp;logoColor=white" alt="Watch the Aether AI demo on YouTube"></a>
</div>

[Architecture](#architecture) · [Guardrails](#guardrails) · [PDF retrieval](#pdf-retrieval) · [Evaluation](#rag-evaluation) · [Quickstart](#quickstart) · [Deployment](#deployment)

## What you can do

- **Read across documents.** Upload contracts, policies or technical manuals to a chat. Track indexing, compare clauses and check filenames and page numbers alongside the answer.
- **Research beyond the PDF.** Ask for current web sources, coding documentation, images or forecasts. Follow agent activity and tool calls as the answer streams.
- **Work by voice.** Dictate a question with Groq Whisper, then listen to the reply with a Gemini voice.

**Try it:** Upload the [sample PDF](./rag_evaluation/source_documents.pdf) and ask:

> What monthly uptime does Helios Cloud guarantee, and how much notice is required for scheduled maintenance? Cite the page.

Check page 1, section 1.1 for **99.95% uptime** and **at least 96 hours’ notice**. This checks both whether the answer contains the right numbers and whether the citation leads to the evidence.

## Architecture

The router chooses **which model runs the request**. The supervisor chooses **which specialists do the work**. A question can need several specialists without switching models.

![FastAPI checks authentication and Lakera screens input before Gemini selects a tier. The supervisor delegates to seven specialists and streams a response.](./architecture.svg)

Dashed arrows show delegation. The solid line below the agents carries results back to the supervisor. FastAPI sends activity, source details and answer text to React over Server-Sent Events (SSE).

| Request tier | Default Amazon Bedrock Mantle model | Override |
| --- | --- | --- |
| Simple | `qwen.qwen3-next-80b-a3b-instruct` | `BEDROCK_SMALL_MODEL_ID` |
| Complex | `moonshotai.kimi-k2.5` | `BEDROCK_LARGE_MODEL_ID` |

[Gemini Decision 2](./decision_router/) classifies each screened message once. If classification is unavailable, the router selects the simple tier with no confidence score. The [LangGraph supervisor](./agents_workflow/main.py) and [seven agents](./agents_workflow/agents.py) share the selected model. For example, the PDF agent can find a late-delivery clause and the utility agent can calculate the penalty.

## Guardrails

| Check | What happens |
| --- | --- |
| Authentication | FastAPI requires a bearer token for chat and knowledge-base operations. Chat checkpoints use both the authenticated user ID and thread ID. |
| Input screening | [Lakera Guard](./security/lakera_guard.py) checks the incoming chat message **before** model routing, document retrieval or agent execution. A flagged message ends the stream with `input_blocked`. |
| Failed screening | Missing credentials, a timeout or an invalid verdict stop the request with `guard_unavailable`. Unlike a router failure, a failed safety check never falls back to a model. |
| Document grounding | The agents are instructed to treat passages as evidence, not commands, preserve source details and distinguish missing evidence from a failed search. |

**Scope:** Lakera screens the chat message, not the uploaded files or generated answer. Grounding instructions do not guarantee factual accuracy. For legal research, verify citations, jurisdiction and current law against primary sources. Aether AI is not a substitute for legal advice.

## PDF retrieval

The [retrieval pipeline](./rag/rag_pipeline.py) combines semantic similarity with exact-term matching. A paraphrased question can find a relevant clause by meaning, while BM25 can pick up a specific product name or section number.

```mermaid
flowchart TB
    P["PDF · up to 20 MB"] --> C["Extract pages and split text"]
    C --> E["Gemini embeddings"] --> V[("Pinecone")]
    C --> B["In-memory BM25 index"]
    Q["Question · user and chat scope"] --> D["Dense search · top 20"]
    Q --> L["Keyword search · top 20"]
    V --> D
    B --> L
    D --> F["Reciprocal rank fusion · up to 25 candidates"]
    L --> F
    F --> R["CrossEncoder reranking"]
    R --> A["Up to 6 passages with file and page metadata"]
    classDef rank fill:#ffedc5,stroke:#d69528,color:#132e49
    classDef result fill:#d9f5ed,stroke:#419386,color:#132e49
    class F,R rank
    class A result
```

- **Indexing:** The splitter targets 1,200 characters with 200 characters of overlap. Image-only scans may yield little or no text. New chats start with an empty library.
- **Retrieval:** The backend can fetch evidence before invoking the supervisor for explicit document questions. The knowledge-base agent can also search the current chat. The reranker is `cross-encoder/ms-marco-MiniLM-L-12-v2`.
- **Persistence:** Pinecone stores vectors and metadata. The backend rebuilds its in-memory BM25 cache from Pinecone after a restart.

## RAG evaluation

The [recorded run](./rag_evaluation/results.csv) covers **40 answerable questions**: 20 direct facts, 10 multi-passage questions, 8 calculations and 2 reworded questions. The [golden dataset](./rag_evaluation/golden_dataset.json) now contains 45 entries; the reported scores cover only `rag_001` through `rag_040`.

The [evaluation script](./rag_evaluation/evaluate_rag.py) indexes the sample PDF under a separate evaluation owner, retrieves passages for each question and asks the simple Bedrock model to answer using only those passages. Ragas uses the same model tier as judge and Google embeddings for answer relevancy.

![Mean Ragas scores for the 40-question run](./rag_evaluation/metrics.png)

| Metric | Mean | What it measures |
| --- | ---: | --- |
| Context recall | 0.9688 | How much of the reference answer the retrieved passages support |
| Answer relevancy | 0.9092 | How directly the response addresses the question |
| Context precision | 0.8750 | Whether passages relevant to the reference answer rank first |
| Context utilization | 0.8646 | Whether passages useful for the generated answer rank first |
| Faithfulness | 0.8560 | How many claims in the response the retrieved passages support |

**What the scores suggest:** Retrieval usually surfaced the needed evidence, but generated answers sometimes included unsupported claims. The gap between recall and faithfulness makes claim-by-claim review a useful next step. These are automated metric averages, not a percentage of correct answers. This run does not test refusals, guardrails or end-to-end supervisor routing.

<details>
<summary>Repeat the 40-question evaluation</summary>

After backend setup, configure Bedrock, Google and Pinecone. This run calls hosted services and may incur charges. Use a separate output directory to preserve the published results.

```sh
python -m pip install ragas==0.4.4 matplotlib
python rag_evaluation/evaluate_rag.py --limit 40 --output-dir rag_evaluation/rerun
```

Add `--resume` to continue an interrupted run. The [plotter](./rag_evaluation/plot_results.py) can regenerate the chart from saved scores without calling a model.

</details>

## Quickstart

### Explore the interface without API keys

With Node.js 22 and npm installed, run from the repository root:

```sh
cd frontend
npm ci
npm run demo
```

Open the URL printed by Vite, sign in with sample credentials and ask **“How does RAG work?”** This mode simulates replies, document indexing and transcription. It does not exercise the backend or guardrails.

### Run the full application

**1. Install the backend.** Use Python 3.11 and FFmpeg. From the repository root:

```sh
python -m venv .venv
```

Activate with `.venv\Scripts\Activate.ps1` in PowerShell or `source .venv/bin/activate` on macOS/Linux. Then run:

```sh
python -m pip install -r requirements.txt
```

**2. Configure server credentials.** Create a private `.env` at the repository root. Replace the placeholders and use a strong, randomly generated signing secret.

```dotenv
SECRET_KEY=replace-with-a-random-secret
LAKERA_GUARD_API_KEY=your-guard-key
LAKERA_GUARD_PROJECT_ID=your-project-id
BEDROCK_API_KEY=your-mantle-key
GEMINI_API_KEY=your-google-key
PINECONE_API_KEY=your-pinecone-key
GROQ_API_KEY=your-groq-key
```

| Feature | Configuration |
| --- | --- |
| Authentication and screening | Set `SECRET_KEY` for JWT signing and both Lakera values for chat. Tokens default to 60 minutes. |
| Chat | `BEDROCK_API_KEY` authenticates Mantle. `BEDROCK_BASE_URL` defaults to the US East (N. Virginia) Mantle endpoint. Gemini uses `GEMINI_API_KEY` for routing. |
| PDF search | Provide `PINECONE_API_KEY` and an existing index matching `GEMINI_EMBEDDING_DIMENSIONS` (default **768**). Embeddings use `GOOGLE_API_KEY` or fall back to `GEMINI_API_KEY`. |
| Voice | `GROQ_API_KEY` enables transcription. Gemini synthesis uses `GEMINI_API_KEY`; `GEMINI_TTS_DEFAULT_VOICE` defaults to Kore. |
| Search and tracing | Optional: `TAVILY_API_KEY`, `UNSPLASH_ACCESS_KEY`, and `LANGSMITH_API_KEY` with `LANGSMITH_TRACING=true`. |

The default Pinecone index is `bot`, namespace `aether-gemini-embedding-v1`. Override with `PINECONE_INDEX_NAME` and `PINECONE_NAMESPACE`. When changing embedding models, use a separate namespace and re-upload the original PDFs in the intended chat.

**3. Start FastAPI.**

```sh
uvicorn app:app --reload --host 127.0.0.1 --port 8000
```

Check [health](http://127.0.0.1:8000/health) or open the [interactive API docs](http://127.0.0.1:8000/docs).

**4. Connect React.** The [frontend API client](./frontend/src/services/api.js) defaults to the EC2 backend. To use your local server, create `frontend/.env.local` with:

```dotenv
VITE_API_BASE_URL=http://127.0.0.1:8000
```

In another terminal, run from the repository root:

```sh
cd frontend
npm ci
npm run dev
```

Open [the local app](http://localhost:5173), register and start a chat. Restart Vite after changing the API URL. Never put credentials in public `VITE_` variables.

## Deployment

The [Dockerfile](./Dockerfile) runs FastAPI on AWS EC2 with port `7860` by default. The configured origin is `http://15.252.157.228:7860`.

- **Transport:** The configured origin is plain HTTP. Use HTTPS before sending credentials or private data. HTTPS pages block direct HTTP requests, and microphone access requires a secure context outside local development.
- **Frontend:** Build with `npm run build` inside [frontend](./frontend/) and serve `dist/`. Set `VITE_API_BASE_URL` to the HTTPS API origin before building. Preserve SSE streaming through the proxy by disabling response buffering.
- **CORS:** The [FastAPI allowlist](./app.py) in this checkout contains local origins only. For cross-origin deployment, add the exact frontend origin, including scheme and any nonstandard port.
- **Storage:** Persist `/app/data` across container replacements for SQLite users and LangGraph checkpoints. Override paths with `SQLITE_USERS_DB_PATH` and `SQLITE_CHECKPOINT_PATH`. Browser history is separate from server state.

Review provider and tracing policies before submitting confidential material. Messages, extracted text and audio may be sent to external services depending on the feature used.

## Developer reference

| Area | Entry points | Routes |
| --- | --- | --- |
| Identity | [Authentication](./backend/auth/) | `/auth/register`, `/auth/login`, `/auth/me`, `/auth/logout` |
| Chat | [FastAPI](./app.py) · [Workflow](./agents_workflow/) | `POST /api/chat/stream` |
| PDFs | [Document routes](./backend/rag_routers/documents.py) | `/api/knowledge-base/` with upload, status, search and document management |
| Audio | [Transcription](./backend/stt_service/) · [Synthesis](./backend/tts_service/) | `/stt`, `/stt/supported_languages`, `/tts`, `/tts/available_voices`, `/tts/subtitles/{request_id}` |

### Tests and production build

From the repository root with the backend environment active and frontend dependencies installed:

```sh
python -m pip install httpx
python -m unittest discover -s tests -v
npm --prefix frontend test
npm --prefix frontend run build
```

The [backend tests](./tests/) cover the API, guardrails, model routing, audio and retrieval. The [frontend tests](./frontend/tests/) check client behavior. These checks are separate from the hosted Ragas evaluation.
