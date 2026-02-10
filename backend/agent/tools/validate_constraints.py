from claude_agent_sdk import tool


@tool(
    name="validate_constraints",
    description="Check a schedule against the constraint config for violations.",
    input_schema={
        "type": "object",
        "properties": {
            "schedule_id": {"type": "string", "description": "Schedule to validate"},
            "constraint_config_id": {"type": "string", "description": "Constraint config to use"},
        },
        "required": ["schedule_id"],
    },
)
async def validate_constraints(args):
    # TODO: implement
    return {"content": [{"type": "text", "text": "validate_constraints not implemented yet"}]}
