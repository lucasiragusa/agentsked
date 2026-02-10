from claude_agent_sdk import tool


@tool(
    name="merge_schedule",
    description="Merge a scenario branch into a target schedule.",
    input_schema={
        "type": "object",
        "properties": {
            "source_schedule_id": {"type": "string", "description": "Scenario to merge from"},
            "target_schedule_id": {"type": "string", "description": "Target schedule to merge into"},
        },
        "required": ["source_schedule_id", "target_schedule_id"],
    },
)
async def merge_schedule(args):
    # TODO: implement
    return {"content": [{"type": "text", "text": "merge_schedule not implemented yet"}]}
