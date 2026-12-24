"""Read-only MCP tools. No database credentials, network calls or application submission."""

from mcp.server.mcpserver import MCPServer

from retrieval import Rank, rank
from workflow import Plan, workflow

server = MCPServer("careerforge")


@server.tool()
def search_passages(question: str, passages: list[str]) -> list[int]:
    """Return zero-based indices of relevant user-supplied passages."""
    return rank(Rank(query=question, texts=passages))


@server.tool()
async def practice_plan(role: str, skills: list[str], gaps: list[str]) -> dict:
    """Suggest a practice plan from an explicit skill comparison."""
    result = await workflow.ainvoke(
        {"plan": Plan(title=role, strengths=skills, gaps=gaps, questions=[])}
    )
    result.pop("plan")
    return result


if __name__ == "__main__":
    server.run()
