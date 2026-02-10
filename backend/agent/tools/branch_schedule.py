from claude_agent_sdk import tool


@tool(
    name="branch_schedule",
    description="Create a new scenario branch from an existing schedule.",
    input_schema={
        "type": "object",
        "properties": {
            "source_schedule_id": {"type": "string", "description": "Schedule to branch from"},
            "name": {"type": "string", "description": "Name for the new branch"},
            "description": {"type": "string", "description": "Description of the scenario"},
        },
        "required": ["source_schedule_id", "name"],
    },
)
async def branch_schedule(args):
    # TODO: implement
    return {"content": [{"type": "text", "text": "branch_schedule not implemented yet"}]}
