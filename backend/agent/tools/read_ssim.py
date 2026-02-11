import json

from claude_agent_sdk import tool


@tool(
    name="read_ssim",
    description="Parse SSIM Type 3 records, expand series into individual flights, load into schedule.",
    input_schema={
        "type": "object",
        "properties": {
            "file_path": {"type": "string", "description": "Path to the SSIM file"},
            "airline_filter": {"type": "string", "description": "Filter by airline designator (e.g. 'SV')"},
            "date_start": {"type": "string", "description": "Start date filter (YYYY-MM-DD)"},
            "date_end": {"type": "string", "description": "End date filter (YYYY-MM-DD)"},
        },
        "required": ["file_path"],
    },
)
async def read_ssim(args):
    from schedules.ssim_parser import import_ssim

    result = import_ssim(
        file_path=args["file_path"],
        airline_filter=args.get("airline_filter"),
        date_start=args.get("date_start"),
        date_end=args.get("date_end"),
    )
    return {"content": [{"type": "text", "text": json.dumps(result, indent=2)}]}
