from claude_agent_sdk import tool


@tool(
    name="update_constraints",
    description="Update the constraint configuration for schedule validation.",
    input_schema={
        "type": "object",
        "properties": {
            "constraint_config_id": {"type": "string", "description": "Config to update"},
            "updates": {"type": "object", "description": "Constraint fields to update"},
        },
        "required": ["updates"],
    },
)
async def update_constraints(args):
    # TODO: implement
    return {"content": [{"type": "text", "text": "update_constraints not implemented yet"}]}
