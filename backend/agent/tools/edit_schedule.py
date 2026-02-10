from claude_agent_sdk import tool


@tool(
    name="edit_schedule",
    description="Make atomic edits to a schedule: retime, cancel, add, swap aircraft, change equipment.",
    input_schema={
        "type": "object",
        "properties": {
            "schedule_id": {"type": "string", "description": "Schedule to edit"},
            "edits": {
                "type": "array",
                "items": {
                    "type": "object",
                    "properties": {
                        "flight_id": {"type": "string"},
                        "action": {
                            "type": "string",
                            "enum": ["retime", "cancel", "add", "swap_aircraft", "change_equipment"],
                        },
                        "params": {"type": "object"},
                    },
                    "required": ["flight_id", "action", "params"],
                },
                "description": "List of edits to apply",
            },
        },
        "required": ["schedule_id", "edits"],
    },
)
async def edit_schedule(args):
    # TODO: implement
    return {"content": [{"type": "text", "text": "edit_schedule not implemented yet"}]}
