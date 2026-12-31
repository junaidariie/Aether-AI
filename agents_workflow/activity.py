"""Public activity events; never serialize graph inputs or raw tool output."""

import re
import time
from urllib.parse import urlsplit
from uuid import uuid4


TOOLS = {
    "web_search_free": ("search", "Searching the web"),
    "web_search_tavily": ("search", "Searching the web"),
    "wikipedia_search": ("search", "Searching Wikipedia"),
    "search_code_docs": ("search", "Searching documentation"),
    "image_search_free": ("search", "Searching for images"),
    "image_search_unsplash": ("search", "Searching for images"),
    "fetch_webpage": ("read", "Reading sources"),
    "search_knowledge_base": ("retrieve", "Retrieving knowledge"),
    "get_current_weather": ("tool", "Checking current weather"),
    "get_weather_forecast": ("tool", "Checking the forecast"),
}


def tool_sources(name, text, url=None):
    if not text or text.lower().startswith(("could not", "provide a valid", "web search failed")):
        return []
    if name == "fetch_webpage":
        urls = [url]
    elif name in TOOLS and TOOLS[name][0] == "search":
        urls = re.findall(r"^(?:URL|Photo page|Source|Image):[ \t]*(https?://\S+)", text, re.M)
    else:
        return []
    sources = []
    for candidate in dict.fromkeys(urls):
        if not isinstance(candidate, str):
            continue
        try:
            parts = urlsplit(candidate)
            if parts.scheme in ("http", "https") and parts.hostname and not parts.username:
                sources.append({"kind": "web", "url": candidate, "domain": parts.hostname})
        except ValueError:
            continue
    return sources


class ExecutionActivity:
    def __init__(self, message_id, encode):
        self.execution_id = str(uuid4())
        self.message_id = message_id or str(uuid4())
        self.started = time.monotonic()
        self.started_at = self.timestamp()
        self.active = {}
        self.research = False
        self.encode = encode

    @staticmethod
    def timestamp():
        return time.time_ns() // 1_000_000

    def emit(self, event, **data):
        return self.encode(event, {
            "execution_id": self.execution_id, "message_id": self.message_id,
            "timestamp": self.timestamp(), **data,
        })

    def start(self, activity_id, kind, description, agent=None):
        if kind in {"search", "read", "retrieve"}:
            self.research = True
        fields = dict(activity_id=activity_id, activity_type=kind,
                      description=description, agent_name=agent)
        self.active[activity_id] = (time.monotonic(), fields)
        return self.emit("activity_started", **fields)

    def complete(self, activity_id):
        started, fields = self.active.pop(activity_id)
        return self.emit("activity_completed", duration_ms=round((time.monotonic() - started) * 1000),
                         **fields)

    def sources(self, activity_id, sources):
        _, fields = self.active[activity_id]
        return self.emit("source_discovered", sources=sources, **fields)

    def finish(self, status, **data):
        return self.emit(f"execution_{status}", started_at=self.started_at, research=self.research,
                         duration_ms=round((time.monotonic() - self.started) * 1000), **data)
