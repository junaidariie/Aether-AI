import unittest

from langchain_core.documents import Document
from rag.rag_pipeline import RagPipeline, _sigmoid


class RagTests(unittest.TestCase):
    def test_sigmoid_handles_large_logits(self):
        self.assertAlmostEqual(_sigmoid(0), 0.5)
        self.assertLess(_sigmoid(-1000), 0.001)
        self.assertGreater(_sigmoid(1000), 0.999)

    def test_bm25_is_scoped_to_chat_thread(self):
        pipeline = RagPipeline.__new__(RagPipeline)
        pipeline._owner_docs = {"user": [
            Document(page_content="contract termination clause", metadata={"thread_id": "one"}),
            Document(page_content="privacy policy clause", metadata={"thread_id": "two"}),
        ]}
        pipeline._bm25 = {}
        retriever = pipeline._get_bm25("user", "one")
        self.assertEqual(len(retriever.docs), 1)
        self.assertEqual(retriever.docs[0].metadata["thread_id"], "one")
        self.assertIs(retriever, pipeline._get_bm25("user", "one"))

    def test_empty_thread_has_no_bm25_retriever(self):
        pipeline = RagPipeline.__new__(RagPipeline)
        pipeline._owner_docs = {"user": []}
        pipeline._bm25 = {}
        self.assertIsNone(pipeline._get_bm25("user", "missing"))
