import asyncio
import json
import queue
import threading

from django.http import StreamingHttpResponse
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_POST

from claude_agent_sdk import (
    AssistantMessage,
    ResultMessage,
    TextBlock,
    ThinkingBlock,
    ToolResultBlock,
    ToolUseBlock,
)

_SENTINEL = object()


def _serialize_content_block(block):
    """Convert an SDK content block to a JSON-safe dict."""
    if isinstance(block, TextBlock):
        return {"type": "text", "text": block.text}
    if isinstance(block, ThinkingBlock):
        return {"type": "thinking", "thinking": block.thinking}
    if isinstance(block, ToolUseBlock):
        return {
            "type": "tool_use",
            "id": block.id,
            "name": block.name,
            "input": block.input,
        }
    if isinstance(block, ToolResultBlock):
        content = block.content
        if isinstance(content, list):
            # Extract text from content list
            texts = []
            for item in content:
                if isinstance(item, dict) and item.get("type") == "text":
                    texts.append(item["text"])
                else:
                    texts.append(str(item))
            content = "\n".join(texts)
        return {
            "type": "tool_result",
            "tool_use_id": block.tool_use_id,
            "content": content or "",
            "is_error": block.is_error or False,
        }
    return {"type": "unknown", "data": str(block)}


def _serialize_message(msg):
    """Convert an SDK message to a JSON-safe dict for SSE."""
    if isinstance(msg, AssistantMessage):
        return {
            "type": "assistant",
            "content": [_serialize_content_block(b) for b in msg.content],
            "model": msg.model,
        }
    if isinstance(msg, ResultMessage):
        return {
            "type": "result",
            "subtype": msg.subtype,
            "is_error": msg.is_error,
            "result": msg.result,
            "duration_ms": msg.duration_ms,
            "num_turns": msg.num_turns,
            "total_cost_usd": msg.total_cost_usd,
        }
    # Fallback for UserMessage, SystemMessage, StreamEvent, etc.
    return {"type": type(msg).__name__.lower(), "data": str(msg)}


@csrf_exempt
@require_POST
def chat(request):
    """POST /api/agent/chat/ — accepts {message, schedule_id?}, streams SSE."""
    body = json.loads(request.body)
    message = body.get("message", "")
    schedule_id = body.get("schedule_id")

    q = queue.Queue()

    def _run_agent():
        """Run the full async agent lifecycle in a daemon thread."""
        async def _async_main():
            from agent.runtime import create_agent_session

            client = create_agent_session(schedule_id=schedule_id)
            await client.connect()
            try:
                await client.query(message)
                async for msg in client.receive_response():
                    q.put(_serialize_message(msg))
            finally:
                await client.disconnect()

        try:
            asyncio.run(_async_main())
        except Exception as e:
            q.put({"type": "error", "message": str(e)})
        finally:
            q.put(_SENTINEL)

    def event_stream():
        thread = threading.Thread(target=_run_agent, daemon=True)
        thread.start()

        while True:
            item = q.get()
            if item is _SENTINEL:
                break
            yield f"data: {json.dumps(item)}\n\n"

        yield "data: [DONE]\n\n"

    response = StreamingHttpResponse(event_stream(), content_type="text/event-stream")
    response["Cache-Control"] = "no-cache"
    response["X-Accel-Buffering"] = "no"
    return response
