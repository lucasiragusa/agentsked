from claude_agent_sdk import ClaudeAgentOptions, ClaudeSDKClient

from agent.tools import mcp_server

SYSTEM_PROMPT = """You are an airline schedule analyst working in AgentSked.
You help analyze, optimize, and manage airline flight schedules.

You have access to tools for:
- Importing SSIM schedule files
- Building aircraft rotations
- Editing schedules (retime, cancel, add flights, swap aircraft)
- Comparing schedule versions (diff)
- Analyzing passenger connections
- Validating operational constraints
- Branching and merging schedule scenarios
- Updating constraint configurations

Always reference schedules and flights by their IDs.
When making changes, explain your reasoning before acting.
After edits, validate constraints and report any violations."""


def create_agent_session(schedule_id=None):
    prompt = SYSTEM_PROMPT
    if schedule_id:
        prompt += f"\n\nCurrent working schedule ID: {schedule_id}"

    return ClaudeSDKClient(ClaudeAgentOptions(
        system_prompt=prompt,
        mcp_servers={"agentsked": mcp_server},
        permission_mode="bypassPermissions",
        max_turns=20,
        include_partial_messages=True,
    ))
