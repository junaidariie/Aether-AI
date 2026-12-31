<div align="center">
  <img src="frontend/src/assets/logo.svg" alt="Aether AI logo" width="76" height="76">
  <h1>Aether AI</h1>
  <p>Legal research and document assistance, powered by a multi-agent AI workflow with Gemini Decisions, Amazon Bedrock and Groq audio services.</p>
  <p><strong>Demo video</strong><br>
    <a href="YOUR_YOUTUBE_DEMO_VIDEO_URL"><img src="https://img.shields.io/badge/WATCH%20THE%20DEMO-YouTube-FF0000?style=for-the-badge&logo=youtube&logoColor=white" alt="Watch the Aether AI demo video"></a>
  </p>
  <p><strong>Backend hosted on Hugging Face</strong><br>
    <a href="https://huggingface.co/spaces/junaid17/SynapseAI"><img src="https://img.shields.io/badge/VIEW%20THE%20BACKEND-Hugging%20Face%20Space-FFD21E?style=for-the-badge&logo=huggingface&logoColor=black" alt="View the Aether AI backend hosted on Hugging Face"></a>
  </p>
</div>

> **Important:** Aether AI is a research and document-assistance tool, not a lawyer and not a substitute for legal advice. Verify legal information against current primary sources and consult a qualified legal professional before acting on it.

## What it does

Aether AI helps users explore documents and research questions through a conversational interface. Lawyers, legal teams, and students can upload their own text-based PDFs—such as contracts, policies, or case materials—and ask questions grounded in the indexed documents. The assistant can also use web research tools for information that may have changed.

- **Ask questions about your PDFs:** retrieve relevant passages and source/page details, summarize material, and compare information across uploaded documents.
- **Track document processing:** see upload progress, indexing, success or failure, and each PDF's indexed page and chunk counts.
- **Research the web:** search for background, current information, and source pages using the available web-search tools.
- **Get routed answers:** Gemini Decision 2 assigns each request to one Bedrock model tier, then a supervisor delegates to a specialist agent or responds directly.
- **Use other assistant tools:** image discovery, news, weather, calculations, unit conversion, and date/time lookup.
- **Speak and listen:** transcribe microphone recordings and have responses read aloud.
- **Use a focused chat workspace:** a dark responsive interface with compact navigation, organized settings, and a streamlined message composer.
- **Follow the work:** see routing, agent, and tool activity while responses stream; auto-follow new output or jump to the latest message, with compact copy, regenerate, audio, and source controls.

### V2 architecture

Each new request is classified once by Gemini Decision 2 into simple or
complex. The selected tier is stored in request-scoped LangGraph state and is
used consistently by the supervisor and every specialist agent:

- simple uses Bedrock Mantle model `qwen.qwen3-next-80b-a3b-instruct`.
- complex uses Bedrock Mantle model `moonshotai.kimi-k2.5`.
- PDF indexing and queries use Google Gemini Embeddings (gemini-embedding-001, 1024 dimensions).
- Browser audio is transcribed with Groq Whisper and synthesized with Google Gemini TTS.

If Gemini Decisions is unavailable, the request safely falls back to the simple Mantle model
without inventing a confidence score.

### Legal-use limitations

The legal workflow comes from general-purpose models, web research, and the documents you provide—not from a dedicated legal model or a built-in legal research database. The application does not verify jurisdiction, establish that a law is current, guarantee legal citations, or provide professional legal judgment. Web search is not a substitute for checking official statutes, regulations, court opinions, and other authoritative primary sources. Review all extracted text and generated answers before relying on them.

PDF ingestion uses text extraction; scanned/image-only PDFs may not yield useful text. The app does not claim to perform a complete contract review, identify every legal risk, or provide OCR-based analysis.

## How it works

### Current supervisor architecture

The client sends an authenticated request to FastAPI, Gemini Decision 2 selects the
model tier, and the LangGraph supervisor answers directly or delegates to a
specialist. PDF questions use the knowledge-base agent and the hybrid RAG pipeline.

![Aether AI current supervisor architecture](./architecture.svg)

*Agent workflow graph: the supervisor routes work to specialist agents. The PDF knowledge-base agent is part of the current application and is described below.*

```text
React client
    │ POST /api/chat/stream (Server-Sent Events)
    ▼
FastAPI ── Gemini Decision 2 ── Amazon Bedrock model tier
    │
    ▼
LangGraph supervisor ── direct response or specialist agent(s)
    ├── document questions ── PDF RAG ── Pinecone + BM25 + reranker
    ├── web research ── Tavily / DuckDuckGo / webpage fetch
    └── other requests ── news, image, weather, or utility tools
```

1. The React frontend sends the message and knowledge-base availability to the authenticated FastAPI stream endpoint. The server scopes document access to the authenticated user.
2. Gemini Decision 2 classifies the request as **simple** or **complex** and selects the Bedrock tier.
3. The LangGraph supervisor answers directly or delegates to one or more specialists. Document questions can be routed to the knowledge-base agent.
4. The backend streams routing, status, agent, tool, and answer-token events to the browser as Server-Sent Events. The frontend batches small token updates to keep streaming responsive.

### Specialist agents

| Agent | Role |
|---|---|
| `chat_agent` | General explanations, writing, and conversation |
| `knowledge_base_agent` | Answers grounded in the authenticated user's uploaded PDFs |
| `web_search_agent` | Web research, search, and fetching public webpages |
| `coding_agent` | Coding guidance and free documentation search |
| `image_search_agent` | Image discovery and source details |
| `weather_agent` | Current conditions and forecasts |
| `utility_agent` | Arithmetic, unit conversion, and date/time |

The knowledge-base agent is designed to preserve document source names and page numbers and to distinguish missing evidence from retrieval failures. As with any generated response, check the cited source material directly.

## Models and routing

The configured models are general-purpose language models; none is represented as a lawyer, legal expert, or legally fine-tuned model. Gemini Decision 2 chooses task complexity, then `model_for_task` assigns one Bedrock Mantle model:

| Task | Amazon Bedrock model |
|---|---|
| Simple | `qwen.qwen3-next-80b-a3b-instruct` |
| Complex | `openai.gpt-oss-120b` |

Set `BEDROCK_API_KEY`, `GEMINI_API_KEY`, and `GROQ_API_KEY` in the backend environment.
Mantle model IDs remain configurable through the environment variables below.

## PDF RAG pipeline

The knowledge base is intended for asking questions about PDFs added to the
current chat. Uploads carry a chat thread ID; a new chat starts with an empty
PDF library. Older vectors without a thread ID remain stored but must be
re-uploaded into a chat to become available there. Its retrieval process is:

1. Extract PDF pages and split text into 256-token chunks with 40-token overlap.
2. Store 768-dimensional Gemini embedding vectors in the existing Pinecone index named `bot` by default, in an isolated namespace. Queries filter results by authenticated user ID.
3. Combine up to 20 dense-vector and 20 BM25 lexical results using reciprocal-rank fusion (up to 25 candidates).
4. Rerank candidates with `cross-encoder/ms-marco-MiniLM-L-12-v2` and return up to 6 passages, with document and page metadata.

PDF uploads are limited to 20 MB each. The frontend keeps per-file upload, indexing, completion, or failure status visible, and the library shows indexed pages and chunks. The backend includes newly ingested chunks from its process cache in document listings while Pinecone's index listing catches up.

Dense vectors are stored in Pinecone; the BM25 document cache is held in backend-process memory and rebuilt from Pinecone after a restart. If a retrieval error leaves no results, the pipeline reports an error instead of a normal no-match; a successful dense or BM25 path can still provide results if the other fails. Reranker failures are no longer silently replaced with unranked results. Document operations and retrieval are scoped to the authenticated user ID.

## RAG evaluation

The RAG pipeline was evaluated on **40 questions** from the golden dataset in
[`rag_evaluation/golden_dataset.json`](./rag_evaluation/golden_dataset.json), using
the source PDF in [`rag_evaluation/source_documents.pdf`](./rag_evaluation/source_documents.pdf).
The PDF was loaded through the production hybrid dense/BM25 retrieval pipeline,
reranked with the CrossEncoder, and answered with the configured simple Bedrock
Mantle model. Ragas scored context precision, context recall, faithfulness, answer
relevancy, and context utilization for every question. All 40 questions were
answerable: 20 direct facts, 10 multi-passage questions, 8 calculations, and 2
reworded questions (20 easy, 2 medium, and 18 hard).

| Metric | Mean score |
|---|---:|
| Context precision | 0.8750 |
| Context recall | 0.9688 |
| Faithfulness | 0.8560 |
| Answer relevancy | 0.9092 |
| Context utilization | 0.8646 |

![RAG evaluation metrics](./rag_evaluation/metrics.png)

The per-question answers, retrieved contexts, retrieval sources, and metric scores
are available in [`rag_evaluation/results.csv`](./rag_evaluation/results.csv).

## Technology

- **Frontend:** React 18, Vite, JavaScript, and CSS.
- **API:** Python 3.11+, FastAPI, and Uvicorn.
- **Agent orchestration:** Gemini Decisions, LangChain, and LangGraph.
- **Model provider:** Amazon Bedrock Mantle, with Gemini Decision 2 routing.
- **Document processing and retrieval:** PyPDF, Hugging Face sentence-transformer embeddings and CrossEncoder reranking, BM25, and Pinecone.
- **Speech:** Groq Whisper for speech-to-text and Google Gemini TTS with 30 prebuilt voices.
- **Deployment:** Docker backend on Hugging Face Spaces; static React frontend on Vercel.

## Project structure

```text
.
├── agents_workflow/       # Supervisor, specialist agents, tools, and model providers
├── backend/
│   ├── rag_routers/       # PDF knowledge-base API
│   ├── stt_service/       # Speech-to-text API
│   └── tts_service/       # Text-to-speech API
├── frontend/              # React + Vite application
├── decision_router/       # Gemini Decision 2 request-complexity routing
├── rag/                   # PDF ingestion and retrieval pipeline
├── architecture.svg       # Current supervisor architecture diagram
├── rag_evaluation/        # Golden dataset, evaluation results, and metric plot
├── app.py                 # FastAPI app and chat SSE endpoint
├── Dockerfile             # Hugging Face Docker Space image
└── requirements.txt       # Python dependencies
```

## Continuous integration

The [CI workflow](.github/workflows/ci.yml) runs backend unit tests, frontend
tests/build, and a Docker build on pushes and pull requests. Tests mock hosted
AI services; they do not consume provider credentials or prove live-provider
availability. Run the backend suite locally with
`python -m unittest discover -s tests -v`.

## Run locally

### Prerequisites

- Python 3.11 or newer.
- Node.js 18 or newer and npm.
- FFmpeg for audio decoding.
- A Groq API key and credentials for any optional services you want to use.
- Pinecone credentials to use PDF knowledge-base features.

### 1. Set up the backend

From the repository root:

```bash
python -m venv .venv
```

Activate the environment (`.venv\Scripts\Activate.ps1` in PowerShell, or `source .venv/bin/activate` on macOS/Linux), then install dependencies:

```bash
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
```

The backend now uses hosted providers. Copy `.env.example` to `.env` and set
`BEDROCK_API_KEY`, `GEMINI_API_KEY`, `GROQ_API_KEY`, and
`PINECONE_API_KEY` as needed. Bedrock Mantle uses the configured
`BEDROCK_BASE_URL`.

Create a root `.env` file with the credentials listed under [Configuration](#configuration). Keep it out of source control. Start the API:

```bash
uvicorn app:app --reload --host 0.0.0.0 --port 8000
```

The local API is at `http://127.0.0.1:8000`; interactive docs are at `http://127.0.0.1:8000/docs`.

### 2. Set up the frontend

In another terminal:

```bash
cd frontend
npm install
```

Copy `frontend/.env.example` to `frontend/.env` and set the backend base URL. For local development:

```text
VITE_API_BASE_URL=http://127.0.0.1:8000
```

Run the development server:

```bash
npm run dev
```

Open `http://localhost:5173`. To build and preview a production bundle, run `npm run build` and `npm run preview` from `frontend/`.

### Rebuild the Gemini embedding index

Existing vectors are incompatible with Gemini Embeddings. Pinecone's five-index
limit prevents this app from creating another index automatically. The default
reuses the old 768-dimensional `bot` index with Gemini output configured to
768 dimensions and `PINECONE_NAMESPACE=aether-gemini-embedding-v1`.
Verify the existing index dimension matches before uploading.
The original vectors remain untouched. Then rebuild from original PDFs:

```bash
python scripts/rebuild_pinecone_index.py ./documents --owner-id USER_ID --index bot
```

The command refuses to create an empty index when no source PDFs are present.

### Testing

Run `python -m unittest discover -s tests` from the repository root and
`npm run build` from `frontend/`. Python integration tests should mock Gemini,
Bedrock, Pinecone, and Groq so paid services are not called in CI. Live provider
smoke tests require the corresponding credentials.

## Configuration

Set backend values in a local root `.env` file or your hosting provider's secret manager. Never put API secrets in frontend `VITE_` variables or commit them.

| Variable | Used for | Required |
|---|---|---|
| `GEMINI_API_KEY` | Gemini Decision 2 routing | Required for intelligent routing; Nova Lite fallback is used if absent |
| `BEDROCK_API_KEY` | Bedrock Mantle authentication | Required for chat inference |
| `BEDROCK_BASE_URL` | Bedrock Mantle OpenAI-compatible endpoint | Optional; defaults to the us-east-1 Mantle endpoint |
| `BEDROCK_SMALL_MODEL_ID` | Simple-task Mantle model ID | Optional; defaults to `openai.gpt-oss-20b` |
| `BEDROCK_LARGE_MODEL_ID` | Complex-task Mantle model ID | Optional; defaults to `openai.gpt-oss-120b` |
| `BEDROCK_MAX_COMPLETION_TOKENS` | Maximum completion budget | Optional; defaults to 4096 |
| `BEDROCK_REASONING_EFFORT` | GPT-OSS reasoning effort | Optional; defaults to low |
| `GOOGLE_API_KEY` | Google embeddings API key (falls back to `GEMINI_API_KEY`) | Required for PDF indexing and search |
| `GEMINI_EMBEDDING_MODEL` | Gemini embedding model ID | Optional; defaults to `models/gemini-embedding-001` |
| `GEMINI_EMBEDDING_DIMENSIONS` | Gemini embedding vector size | Optional; defaults to 1024 |
| `GROQ_API_KEY` | Whisper speech-to-text API | Required for microphone transcription |
| `gemini-3.8-flash-lite-tts` | Fixed Gemini text-to-speech model | Used by `/tts` |
| `GEMINI_TTS_DEFAULT_VOICE` | Default Gemini TTS voice | Optional; defaults to Kore |
| `PINECONE_API_KEY` | PDF vector storage and retrieval | For knowledge-base features |
| `PINECONE_INDEX_NAME` | Existing Pinecone index matching Gemini output dimension | Defaults to `bot` |
| `PINECONE_NAMESPACE` | Isolated Gemini vector namespace | Optional; defaults to `aether-gemini-embedding-v1` |
| `TAVILY_API_KEY` | Tavily web search | Optional; DuckDuckGo search is also available |
| `UNSPLASH_ACCESS_KEY` | Unsplash image search | Optional |
| `LANGSMITH_TRACING` | Enable LangSmith tracing | Optional |
| `LANGSMITH_API_KEY` | LangSmith authentication | Required when tracing is enabled |
| `LANGSMITH_PROJECT` | LangSmith project name | Optional |
| `LANGSMITH_HIDE_INPUTS` | Hide traced inputs | Optional |
| `LANGSMITH_HIDE_OUTPUTS` | Hide traced outputs | Optional |
| `SQLITE_CHECKPOINT_PATH` | Persistent LangGraph checkpoint database | Optional; defaults to `data/aether_checkpoints.sqlite` |

The frontend's `VITE_API_BASE_URL` is a public backend URL, not a secret. The repository's production frontend configuration points to `https://junaid17-synapseai.hf.space`; local development can point it at `http://127.0.0.1:8000`. Set the same value in Vercel's project environment settings for the production deployment.

## API overview

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/` | API welcome/status response |
| `GET` | `/health` | Health check |
| `POST` | `/api/chat/stream` | Stream a routed chat response as SSE |
| `POST` | `/stt` | Transcribe uploaded audio with optional language detection |
| `GET` | `/stt/supported_languages` | List supported speech-recognition language codes |
| `POST` | `/tts` | Generate read-aloud audio |
| `GET` | `/tts/available_voices` | List available voices |
| `GET` | `/tts/subtitles/{request_id}` | Retrieve generated speech subtitles |
| `GET` | `/api/knowledge-base/documents` | List PDFs for the authenticated user |
| `POST` | `/api/knowledge-base/upload` | Upload and index PDF documents |
| `GET` | `/api/knowledge-base/status` | Check knowledge-base status |
| `POST` | `/api/knowledge-base/search` | Test retrieval against indexed PDFs |
| `DELETE` | `/api/knowledge-base/documents/{document_id}` | Remove one PDF |
| `DELETE` | `/api/knowledge-base/documents` | Remove PDFs for the authenticated user |

Chat and knowledge-base endpoints require a valid bearer token. The upload endpoint accepts PDFs up to 20 MB each. Full request and response schemas are available at `/docs`.

## Deployment

### Backend: Hugging Face Spaces

The root Dockerfile configures the backend container to listen on port `7860`. The live backend is [junaid17/SynapseAI](https://huggingface.co/spaces/junaid17/SynapseAI).

1. Create or open a Docker Space and push this repository.
2. Add `BEDROCK_API_KEY`, `GEMINI_API_KEY`, `GROQ_API_KEY`, and `PINECONE_API_KEY` in the Space's **Settings → Variables and secrets**.
3. Wait for the image to build, then check `/health` and `/docs` on the Space domain.
4. Set the production frontend origin in the CORS allowlist in `app.py` before allowing browser requests from Vercel.

### Frontend: Vercel

The live frontend is [aether-ai-iota-sand.vercel.app](https://aether-ai-iota-sand.vercel.app/). Set `VITE_API_BASE_URL` to `https://junaid17-synapseai.hf.space` in Vercel's project environment settings and redeploy after changes. Vite embeds `VITE_` values in the public client bundle, so only use public configuration values there.

**Production CORS:** `app.py` currently lists local development origins. Add `https://aether-ai-iota-sand.vercel.app` (and any other intended frontend origins) to the backend allowlist before expecting the browser app to call the API successfully. Avoid a permissive wildcard for a public deployment.

## Privacy and limitations

- **Authentication and PDF scope:** chat and knowledge-base endpoints require authentication and scope document operations to the authenticated user. Review configured provider policies and deployment access controls before sending sensitive material.
- **External providers:** model prompts, web searches, and uploaded-document retrieval may involve the configured model, search, embedding, reranking, and vector-storage services. Review their policies before sending sensitive or privileged material.
- **Chat memory:** conversation state is stored in the SQLite LangGraph checkpointer at `SQLITE_CHECKPOINT_PATH`; the browser UI also stores its displayed history locally.
- **PDF persistence and retrieval:** vectors are stored in Pinecone, while BM25 indexing is in process memory. A backend restart clears the BM25 cache; vectors remain in Pinecone.
- **PDF scope:** uploads must be PDFs and are limited to 20 MB each. Text extraction may not work well for scanned/image-only documents.
- **Legal accuracy:** no legal database, jurisdiction-specific verification, or guarantee of current law or citation accuracy is built in. Verify answers with official sources and qualified counsel.
- **Hosting resources:** embedding, reranking, and speech models may require time and memory to download and initialize.
