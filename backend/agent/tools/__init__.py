from claude_agent_sdk import create_sdk_mcp_server

from agent.tools.read_ssim import read_ssim
from agent.tools.build_rotations import build_rotations
from agent.tools.edit_schedule import edit_schedule
from agent.tools.compare_schedules import compare_schedules
from agent.tools.analyze_connections import analyze_connections
from agent.tools.validate_constraints import validate_constraints
from agent.tools.branch_schedule import branch_schedule
from agent.tools.merge_schedule import merge_schedule
from agent.tools.update_constraints import update_constraints
from agent.tools.query_schedule import query_schedule
from agent.tools.highlight_flights import highlight_flights

all_tools = [
    query_schedule,
    highlight_flights,
    read_ssim,
    build_rotations,
    edit_schedule,
    compare_schedules,
    analyze_connections,
    validate_constraints,
    branch_schedule,
    merge_schedule,
    update_constraints,
]

mcp_server = create_sdk_mcp_server("agentsked-tools", tools=all_tools)
