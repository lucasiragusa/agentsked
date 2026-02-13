from claude_agent_sdk import tool


@tool(
    name="highlight_flights",
    description=(
        "Highlight specific flights on the Gantt chart UI. Use this after discussing "
        "specific flights so the user can visually locate them. The user will see a "
        "clickable button to toggle the highlight on/off."
    ),
    input_schema={
        "type": "object",
        "properties": {
            "flight_ids": {
                "type": "array",
                "items": {"type": "string"},
                "description": "List of flight UUIDs to highlight on the Gantt chart",
            },
            "label": {
                "type": "string",
                "description": "Short label for the highlight button (e.g. 'NEOM flights Feb 19')",
            },
        },
        "required": ["flight_ids", "label"],
    },
)
async def highlight_flights(args):
    flight_ids = args["flight_ids"]
    label = args.get("label", f"{len(flight_ids)} flights")

    if not flight_ids:
        return {
            "content": [{"type": "text", "text": "No flight IDs provided."}],
            "isError": True,
        }

    return {
        "content": [
            {
                "type": "text",
                "text": f"Highlighted {len(flight_ids)} flights: {label}",
            }
        ],
    }
