from claude_agent_sdk import tool


@tool(
    name="build_rotations",
    description="Assign flights to aircraft rotations using specified strategy (LIFO or FIFO).",
    input_schema={
        "type": "object",
        "properties": {
            "schedule_id": {"type": "string", "description": "Schedule to build rotations for"},
            "strategy": {"type": "string", "enum": ["LIFO", "FIFO"], "description": "Rotation strategy"},
            "aircraft_type": {"type": "string", "description": "Filter by aircraft type"},
        },
        "required": ["schedule_id", "strategy"],
    },
)
async def build_rotations(args):
    # TODO: implement
    return {"content": [{"type": "text", "text": "build_rotations not implemented yet"}]}
