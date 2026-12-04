from __future__ import annotations

import asyncio
import json
import threading
from typing import Any, AsyncIterator


class EventBus:
    """Thread-safe pub/sub event bus bridging worker threads to async FastAPI SSE streams."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._subscribers: set[tuple[asyncio.AbstractEventLoop, asyncio.Queue[dict[str, Any]]]] = set()

    def publish(self, event_type: str, payload: dict[str, Any]) -> None:
        message = {"event": event_type, "data": payload}
        with self._lock:
            subs = list(self._subscribers)
        for loop, queue in subs:
            if loop.is_closed():
                continue
            try:
                loop.call_soon_threadsafe(self._safe_put, queue, message)
            except RuntimeError:
                pass

    @staticmethod
    def _safe_put(queue: asyncio.Queue[dict[str, Any]], message: dict[str, Any]) -> None:
        if queue.full():
            try:
                queue.get_nowait()
            except asyncio.QueueEmpty:
                pass
        try:
            queue.put_nowait(message)
        except asyncio.QueueFull:
            pass

    async def subscribe(self) -> AsyncIterator[dict[str, str]]:
        loop = asyncio.get_running_loop()
        queue: asyncio.Queue[dict[str, Any]] = asyncio.Queue(maxsize=200)
        entry = (loop, queue)
        with self._lock:
            self._subscribers.add(entry)
        try:
            while True:
                item = await queue.get()
                yield {
                    "event": item["event"],
                    "data": json.dumps(item["data"], default=str),
                }
        finally:
            with self._lock:
                self._subscribers.discard(entry)


event_bus = EventBus()
