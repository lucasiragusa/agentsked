import asyncio
import json

from django.http import StreamingHttpResponse
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_POST


@csrf_exempt
@require_POST
def chat(request):
    """POST /api/agent/chat/ — accepts {message, schedule_id?}, streams SSE."""
    body = json.loads(request.body)
    message = body.get("message", "")
    schedule_id = body.get("schedule_id")

    def event_stream():
        async def run():
            from agent.runtime import create_agent_session

            client = create_agent_session(schedule_id=schedule_id)
            await client.connect()
            try:
                await client.query(message)
                async for msg in client.receive_messages():
                    yield f"data: {json.dumps({'type': type(msg).__name__, 'data': str(msg)})}\n\n"
            finally:
                await client.disconnect()

        loop = asyncio.new_event_loop()
        gen = run()
        try:
            while True:
                chunk = loop.run_until_complete(gen.__anext__())
                yield chunk
        except StopAsyncIteration:
            pass
        finally:
            loop.close()
        yield "data: [DONE]\n\n"

    response = StreamingHttpResponse(event_stream(), content_type="text/event-stream")
    response["Cache-Control"] = "no-cache"
    response["X-Accel-Buffering"] = "no"
    return response
