from langsmith import traceable
import os
import math
import time
import uuid
import logging

import torch
from dotenv import load_dotenv
from pinecone import Pinecone
from sentence_transformers import CrossEncoder
from langchain_core.documents import Document
from langchain_google_genai import GoogleGenerativeAIEmbeddings
from langchain_pinecone import PineconeVectorStore
from langchain_community.retrievers import BM25Retriever
from langchain_community.document_loaders import PyPDFLoader
from langchain_text_splitters import RecursiveCharacterTextSplitter


load_dotenv()

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

INDEX_NAME = os.getenv("PINECONE_INDEX_NAME", "bot")
EMBEDDING_MODEL = os.getenv("GEMINI_EMBEDDING_MODEL", "models/gemini-embedding-001")
EMBEDDING_DIMENSIONS = int(os.getenv("GEMINI_EMBEDDING_DIMENSIONS", "768"))

# Chunking uses characters because Gemini is a remote embedding service.
CHUNK_SIZE = 1200
CHUNK_OVERLAP = 200
MIN_CHUNK_CHARS = 30
SEPARATORS = ["\n\n", "\n", ". ", "? ", "! ", "; ", ", ", " ", ""]

# Retrieval funnel: dense(20) + BM25(20) -> RRF(25) -> cross-encoder(6) -> LLM
DENSE_K = 20
SPARSE_K = 20
RRF_K = 60
RRF_TOP_K = 25
FINAL_TOP_K = 6
MIN_RERANK_SCORE = 0.01


def _sigmoid(x: float) -> float:
    """Numerically stable sigmoid (maps a logit into 0-1; not a calibrated probability)."""
    if x >= 0:
        return 1 / (1 + math.exp(-x))
    e = math.exp(x)
    return e / (1 + e)


class RagPipeline:

    def __init__(
        self,
        index_name=INDEX_NAME,
        embedding_model=None,
        reranker_model="cross-encoder/ms-marco-MiniLM-L-12-v2",
    ):
        api_key = os.getenv("PINECONE_API_KEY")

        if not api_key:
            raise ValueError("PINECONE_API_KEY not found in environment variables.")

        self.pc = Pinecone(api_key=api_key)
        self.index_name = index_name

        # Per-owner caches: chunks (for BM25) and the BM25 retriever built from them
        self._owner_docs: dict[str, list[Document]] = {}
        self._bm25: dict[tuple[str, str], BM25Retriever] = {}

        self.namespace = os.getenv("PINECONE_NAMESPACE", "aether-gemini-embedding-v1")
        self._ensure_index()

        logger.info("Configuring Google Gemini embeddings...")
        google_api_key = os.getenv("GOOGLE_API_KEY") or os.getenv("GEMINI_API_KEY")
        if not google_api_key:
            raise RuntimeError("GOOGLE_API_KEY is required for Gemini embeddings.")
        self.embeddings = GoogleGenerativeAIEmbeddings(
            model=embedding_model or EMBEDDING_MODEL,
            google_api_key=google_api_key,
            output_dimensionality=EMBEDDING_DIMENSIONS,
        )

        logger.info(f"Loading CrossEncoder reranker model ({reranker_model})...")
        self.cross_encoder = CrossEncoder(reranker_model, max_length=512)
        logger.info("CrossEncoder reranker loaded successfully.")

    # ==========================================
    # INDEX / STORE HELPERS
    # ==========================================

    @traceable(name="_ensure_index", run_type="chain")
    def _ensure_index(self):
        try:
            if self.index_name not in self.pc.list_indexes().names():
                raise RuntimeError(
                    f"Pinecone index '{self.index_name}' does not exist. The project has "
                    "reached its serverless-index limit. Set PINECONE_INDEX_NAME to an "
                    f"existing {EMBEDDING_DIMENSIONS}-dimensional index; Gemini vectors "
                    "use a separate PINECONE_NAMESPACE."
                )
            description = self.pc.describe_index(self.index_name)
            dimension = description.dimension
            if dimension != EMBEDDING_DIMENSIONS:
                raise RuntimeError(
                    f"Pinecone index '{self.index_name}' has dimension {dimension}; "
                    f"Gemini embeddings require {EMBEDDING_DIMENSIONS}. Select a compatible index."
                )

        except Exception:
            logger.exception("Error ensuring index existence.")
            raise

    def _vector_store(self):
        return PineconeVectorStore(
            index=self.pc.Index(self.index_name),
            embedding=self.embeddings,
            namespace=self.namespace,
        )

    @traceable(name="_iter_owner_vectors", run_type="chain")
    def _iter_owner_vectors(self, owner_id: str, namespace: str | None = None):
        """Yield the metadata dict of every vector belonging to one owner."""
        index = self.pc.Index(self.index_name)

        selected_namespace = self.namespace if namespace is None else namespace
        for id_batch in index.list(namespace=selected_namespace):
            for offset in range(0, len(id_batch), 1000):
                response = index.fetch(ids=id_batch[offset:offset + 1000], namespace=selected_namespace)
                for vector in response.vectors.values():
                    metadata = dict(vector.metadata or {})
                    if metadata.get("owner_id") == owner_id:
                        yield metadata

    # ==========================================
    # OWNER CACHES (BM25 SIDE)
    # ==========================================

    @traceable(name="_get_owner_docs", run_type="chain")
    def _get_owner_docs(self, owner_id: str) -> list[Document]:
        """Chunks for one owner; lazily rebuilt from Pinecone after a restart."""
        if owner_id not in self._owner_docs:
            docs = []
            for metadata in self._iter_owner_vectors(owner_id):
                text = metadata.pop("text", "")
                if text.strip():
                    docs.append(Document(page_content=text, metadata=metadata))
            self._owner_docs[owner_id] = docs
            logger.info(f"Loaded {len(docs)} chunks for BM25 (owner cache).")

        return self._owner_docs[owner_id]

    @traceable(name="_get_bm25", run_type="chain")
    def _get_bm25(self, owner_id: str, thread_id: str = ""):
        cache_key = (owner_id, thread_id)
        if cache_key not in self._bm25:
            docs = [doc for doc in self._get_owner_docs(owner_id)
                    if not thread_id or doc.metadata.get("thread_id") == thread_id]
            if not docs:
                return None
            self._bm25[cache_key] = BM25Retriever.from_documents(docs)

        return self._bm25[cache_key]

    # ==========================================
    # INGESTION HELPERS
    # ==========================================

    @traceable(name="_load_docs", run_type="chain")
    def _load_docs(self, pdf_path: str):
        try:
            logger.info(f"Loading PDF: {pdf_path}")
            documents = PyPDFLoader(pdf_path).load()
            logger.info(f"Loaded {len(documents)} pages.")
            return documents

        except Exception:
            logger.exception("Error loading PDF.")
            raise

    @traceable(name="_split_docs", run_type="chain")
    def _split_docs(self, docs, chunk_size=CHUNK_SIZE, chunk_overlap=CHUNK_OVERLAP):
        """Recursive splitting (paragraph > line > sentence > clause > word)."""
        logger.info("Splitting documents into chunks...")

        splitter = RecursiveCharacterTextSplitter(
            chunk_size=chunk_size,
            chunk_overlap=chunk_overlap,
            separators=SEPARATORS,
            keep_separator="end",
        )

        chunks = [
            chunk for chunk in splitter.split_documents(docs)
            if len(chunk.page_content.strip()) >= MIN_CHUNK_CHARS
        ]

        logger.info(f"Generated {len(chunks)} chunks.")
        return chunks

    @traceable(name="_add_docs", run_type="chain")
    def _add_docs(self, split_docs):
        try:
            logger.info("Uploading chunks to Pinecone...")

            ids = [doc.metadata["vector_id"] for doc in split_docs]
            self._vector_store().add_documents(split_docs, ids=ids)

            logger.info("Documents uploaded to Pinecone successfully.")

        except Exception:
            logger.exception("Error uploading documents.")
            raise

    # ==========================================
    # RETRIEVAL
    # ==========================================

    def _dense_retriever(self, owner_id: str, thread_id: str = "", k=DENSE_K):
        metadata_filter = {"owner_id": owner_id}
        if thread_id:
            metadata_filter["thread_id"] = thread_id
        return self._vector_store().as_retriever(
            search_kwargs={"k": k, "filter": metadata_filter}
        )

    @traceable(name="rag_hybrid_retrieval", run_type="retriever", tags=["rag", "retrieval"], metadata={"component": "rag_pipeline", "stage": "hybrid_retrieval"})
    def _hybrid_retrieve(
        self,
        query: str,
        owner_id: str,
        thread_id: str = "",
        dense_k=DENSE_K,
        sparse_k=SPARSE_K,
        rrf_k=RRF_K,
        rrf_top_k=RRF_TOP_K,
    ):
        try:
            # ---------- Dense ----------
            dense_docs = []
            retrieval_errors = []
            try:
                dense_docs = self._dense_retriever(owner_id, thread_id, k=dense_k).invoke(query)
                logger.info(f"Dense retrieval returned {len(dense_docs)} documents.")
            except Exception as exc:
                logger.exception("Dense retrieval failed.")
                retrieval_errors.append(exc)

            # ---------- BM25 ----------
            bm25_docs = []
            try:
                bm25 = self._get_bm25(owner_id, thread_id)
                if bm25:
                    bm25.k = sparse_k
                    bm25_docs = bm25.invoke(query)
                    logger.info(f"BM25 retrieval returned {len(bm25_docs)} documents.")
            except Exception as exc:
                logger.exception("BM25 retrieval failed.")
                retrieval_errors.append(exc)

            if (
                retrieval_errors
                and not dense_docs
                and not bm25_docs
                and any(
                    not thread_id or doc.metadata.get("thread_id") == thread_id
                    for doc in self._owner_docs.get(owner_id, [])
                )
            ):
                raise RuntimeError(
                    "Knowledge-base retrieval returned no results after a retrieval error."
                ) from retrieval_errors[0]

            # ---------- Reciprocal Rank Fusion ----------
            fused = {}

            for source_name, docs in (("dense", dense_docs), ("bm25", bm25_docs)):
                for rank, doc in enumerate(docs, start=1):
                    key = doc.metadata.get("vector_id") or doc.page_content.strip()

                    entry = fused.setdefault(
                        key, {"doc": doc, "score": 0.0, "ranks": {}}
                    )
                    entry["score"] += 1 / (rrf_k + rank)
                    entry["ranks"][source_name] = rank

            ranked = sorted(fused.values(), key=lambda e: e["score"], reverse=True)

            fused_docs = []
            for entry in ranked[:rrf_top_k]:
                doc = entry["doc"]
                # Copy so cached documents never get polluted with per-query metadata
                fused_docs.append(
                    Document(
                        page_content=doc.page_content,
                        metadata={
                            **doc.metadata,
                            "rrf_score": round(entry["score"], 6),
                            "retrieval_sources": list(entry["ranks"].keys()),
                            "dense_rank": entry["ranks"].get("dense"),
                            "bm25_rank": entry["ranks"].get("bm25"),
                        },
                    )
                )

            logger.info(f"RRF fusion produced {len(fused_docs)} candidates.")
            return fused_docs

        except Exception:
            logger.exception("Error during hybrid retrieval.")
            raise

    @traceable(name="rag_cross_encoder_reranking", run_type="chain", tags=["rag", "reranking"], metadata={"component": "rag_pipeline", "stage": "reranking"})
    def _rerank(
        self,
        query: str,
        docs: list,
        top_k=FINAL_TOP_K,
        min_score=MIN_RERANK_SCORE,
    ):
        if not docs:
            return []

        logger.info(f"Reranking {len(docs)} documents using CrossEncoder...")

        pairs = [(query, doc.page_content) for doc in docs]

        # Raw logits: predict() would otherwise apply its own sigmoid by default,
        # and we apply one ourselves below (double sigmoid squashes the scores).
        raw_scores = self.cross_encoder.predict(
            pairs, activation_fn=torch.nn.Identity()
        )

        scored = []
        for raw, doc in zip(raw_scores, docs):
            raw = float(raw)
            doc.metadata["rerank_raw_score"] = round(raw, 6)
            doc.metadata["rerank_score"] = round(_sigmoid(raw), 4)
            scored.append((raw, doc))

        scored.sort(key=lambda x: x[0], reverse=True)

        final = [
            doc for _, doc in scored[:top_k]
            if doc.metadata["rerank_score"] >= min_score
        ]

        logger.info(f"Reranking done. Returning {len(final)} documents.")
        return final

    # ==========================================
    # PUBLIC INTERFACES
    # ==========================================

    @traceable(name="ingest_pdf", run_type="chain")
    def ingest_pdf(
        self,
        pdf_path: str,
        chunk_size=CHUNK_SIZE,
        chunk_overlap=CHUNK_OVERLAP,
        filename: str | None = None,
        document_id: str | None = None,
        *,
        owner_id: str,
        thread_id: str = "",
    ) -> dict:
        """Load, split, and index a PDF."""

        try:
            logger.info("Starting ingestion for: %s", pdf_path)

            # Drop blank pages (e.g. scanned PDFs with no text layer)
            raw_docs = [
                d for d in self._load_docs(pdf_path) if d.page_content.strip()
            ]

            if not raw_docs:
                return {
                    "success": False,
                    "message": "No readable pages were found in the PDF.",
                    "chunks": 0,
                }

            document_id = document_id or str(uuid.uuid4())
            display_name = filename or os.path.basename(pdf_path)

            for page_number, doc in enumerate(raw_docs):
                doc.metadata["source"] = display_name
                doc.metadata["filename"] = display_name
                doc.metadata["document_id"] = document_id
                doc.metadata["owner_id"] = owner_id
                doc.metadata["thread_id"] = thread_id
                doc.metadata["page"] = doc.metadata.get("page", page_number)

            split_chunks = self._split_docs(
                raw_docs, chunk_size=chunk_size, chunk_overlap=chunk_overlap
            )

            if not split_chunks:
                return {
                    "success": False,
                    "message": "No document chunks were generated.",
                    "chunks": 0,
                }

            for chunk_number, doc in enumerate(split_chunks):
                doc.metadata["vector_id"] = f"{document_id}-{chunk_number}"

            # Load existing owner chunks BEFORE upserting, then append the new ones
            # (Pinecone is eventually consistent, so re-listing right after an upsert can miss them)
            owner_docs = self._get_owner_docs(owner_id)

            self._add_docs(split_chunks)

            owner_docs.extend(split_chunks)
            self._bm25.pop((owner_id, thread_id), None)

            logger.info("Ingestion completed for: %s", pdf_path)

            return {
                "success": True,
                "message": "PDF ingestion completed.",
                "document_id": document_id,
                "filename": display_name,
                "pages": len(raw_docs),
                "chunks": len(split_chunks),
            }

        except Exception as exc:
            logger.exception("Failed to ingest PDF: %s", pdf_path)

            return {
                "success": False,
                "message": f"PDF ingestion failed: {exc}",
                "chunks": 0,
            }

    @traceable(name="list_documents", run_type="chain")
    def list_documents(self, owner_id: str, thread_id: str = "") -> list[dict]:
        """Return uploaded documents, including chunks not yet visible in the index."""
        self._get_owner_docs(owner_id)
        chunks_by_id = {}
        for metadata in self._iter_owner_vectors(owner_id):
            vector_id = metadata.get("vector_id")
            key = ("vector", str(vector_id)) if vector_id is not None else ("indexed", len(chunks_by_id))
            chunks_by_id[key] = metadata

        for doc in self._owner_docs.get(owner_id, []):
            metadata = doc.metadata
            vector_id = metadata.get("vector_id")
            key = ("vector", str(vector_id)) if vector_id is not None else ("cached", len(chunks_by_id))
            chunks_by_id.setdefault(key, metadata)

        documents = {}
        for metadata in chunks_by_id.values():
            if thread_id and metadata.get("thread_id") != thread_id:
                continue
            document_id = metadata.get("document_id")
            if not document_id:
                continue

            key = str(document_id)
            item = documents.setdefault(key, {
                "id": key,
                "filename": str(
                    metadata.get("filename") or metadata.get("source") or "Unknown document"
                ),
                "chunks": 0,
                "pages": set(),
            })
            item["chunks"] += 1

            page = metadata.get("page")
            if page is not None:
                item["pages"].add(str(int(page)))

        return sorted(
            [{**item, "pages": len(item["pages"])} for item in documents.values()],
            key=lambda item: item["filename"].casefold(),
        )

    @traceable(name="delete_document", run_type="chain")
    def delete_document(self, document_id: str, owner_id: str) -> None:
        """Delete one indexed document without affecting other uploads."""
        self.pc.Index(self.index_name).delete(
            filter={"document_id": document_id, "owner_id": owner_id},
            namespace=self.namespace,
        )
        self.pc.Index(self.index_name).delete(
            filter={"document_id": document_id, "owner_id": owner_id},
            namespace="",
        )

        if owner_id in self._owner_docs:
            self._owner_docs[owner_id] = [
                doc for doc in self._owner_docs[owner_id]
                if doc.metadata.get("document_id") != document_id
            ]
        for key in list(self._bm25):
            if key[0] == owner_id:
                self._bm25.pop(key, None)

    @traceable(name="delete_documents", run_type="chain")
    def delete_documents(self, owner_id: str):
        """Delete all documents belonging to one owner from the index and local caches."""
        self.pc.Index(self.index_name).delete(filter={"owner_id": owner_id}, namespace=self.namespace)
        self.pc.Index(self.index_name).delete(filter={"owner_id": owner_id}, namespace="")

        self._owner_docs.pop(owner_id, None)
        for key in list(self._bm25):
            if key[0] == owner_id:
                self._bm25.pop(key, None)

    @traceable(name="rag_retrieval", run_type="retriever", tags=["rag", "retrieval"], metadata={"component": "rag_pipeline", "stage": "retrieval"})
    def retrieve(
        self,
        query: str,
        owner_id: str,
        thread_id: str = "",
        dense_k=DENSE_K,
        sparse_k=SPARSE_K,
        rrf_k=RRF_K,
        rrf_top_k=RRF_TOP_K,
        top_k=FINAL_TOP_K,
        min_rerank_score=MIN_RERANK_SCORE,
    ) -> dict:
        """Dense + BM25 -> RRF -> CrossEncoder -> top chunks formatted for the LLM."""

        empty = {
            "success": True,
            "has_documents": False,
            "query": query,
            "context": "",
            "sources": [],
            "documents": [],
            "count": 0,
        }

        try:
            empty["has_documents"] = bool([
                doc for doc in self._get_owner_docs(owner_id)
                if not thread_id or doc.metadata.get("thread_id") == thread_id
            ])
            logger.info(f"Processing retrieval query: '{query}'")

            candidate_docs = self._hybrid_retrieve(
                query=query,
                owner_id=owner_id,
                thread_id=thread_id,
                dense_k=dense_k,
                sparse_k=sparse_k,
                rrf_k=rrf_k,
                rrf_top_k=rrf_top_k,
            )

            if not candidate_docs:
                return empty

            final_docs = self._rerank(
                query, candidate_docs, top_k=top_k, min_score=min_rerank_score
            )

            if not final_docs:
                return empty

            context = "\n\n".join(doc.page_content for doc in final_docs)

            sources = [
                {
                    "source": doc.metadata.get("source", "Unknown"),
                    "page": int(doc.metadata.get("page", 0)) + 1,
                    "rrf_score": doc.metadata.get("rrf_score", 0.0),
                    "rerank_score": doc.metadata.get("rerank_score", 0.0),
                    "retrieval_sources": doc.metadata.get("retrieval_sources", []),
                    "dense_rank": doc.metadata.get("dense_rank"),
                    "bm25_rank": doc.metadata.get("bm25_rank"),
                }
                for doc in final_docs
            ]

            return {
                "success": True,
                "has_documents": True,
                "query": query,
                "context": context,
                "sources": sources,
                "documents": final_docs,
                "count": len(final_docs),
            }

        except Exception:
            logger.exception("Error during retrieval.")

            return {
                **empty,
                "success": False,
                "reason": "Knowledge-base retrieval failed. Check the backend logs for details.",
            }
