"""Rebuild a Gemini-embedding Pinecone index from existing PDF files.

This script writes to a separate namespace of an existing compatible
index. Previous vectors remain untouched.
"""

import argparse
import logging
import os
from pathlib import Path

from rag.rag_pipeline import RagPipeline

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("documents", type=Path, help="Directory containing original PDF files")
    parser.add_argument("--owner-id", required=True, help="Owner ID stored in Pinecone metadata")
    parser.add_argument(
        "--index",
        default=os.getenv("PINECONE_INDEX_NAME", "bot"),
        help="Existing Pinecone index with GEMINI_EMBEDDING_DIMENSIONS dimensions",
    )
    args = parser.parse_args()

    pdf_files = sorted(args.documents.glob("*.pdf"))
    if not pdf_files:
        raise SystemExit(f"No PDF files found in {args.documents}; refusing to create an empty index.")

    pipeline = RagPipeline(index_name=args.index)
    results = []
    for pdf_path in pdf_files:
        result = pipeline.ingest_pdf(
            str(pdf_path),
            filename=pdf_path.name,
            owner_id=args.owner_id,
        )
        results.append(result)
        logger.info("Indexed %s: %s", pdf_path.name, result)

    failed = [result for result in results if not result.get("success")]
    if failed:
        raise SystemExit(f"{len(failed)} document(s) failed; keep the previous index and inspect the logs.")
    logger.info("Gemini embedding index %s rebuilt successfully from %d PDFs.", args.index, len(pdf_files))


if __name__ == "__main__":
    main()
