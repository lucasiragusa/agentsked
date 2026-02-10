from claude_agent_sdk import tool


@tool(
    name="compare_schedules",
    description="Diff two schedules and return structured comparison with change types.",
    input_schema={
        "type": "object",
        "properties": {
            "base_schedule_id": {"type": "string", "description": "Base schedule for comparison"},
            "new_schedule_id": {"type": "string", "description": "New schedule to compare against base"},
        },
        "required": ["base_schedule_id", "new_schedule_id"],
    },
)
async def compare_schedules(args):
    # TODO: implement
    return {"content": [{"type": "text", "text": "compare_schedules not implemented yet"}]}
