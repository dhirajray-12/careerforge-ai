import asyncio
import json

import httpx
import pytest
from fastapi.testclient import TestClient

from app import app
from gateway import Request, cache, failures, generate
from retrieval import Rank, rank, semantic_chunks
from tools_stdio import practice_plan

client = TestClient(app)
headers = {"Authorization": "Bearer " + "s" * 32}


@pytest.fixture(autouse=True)
def isolate(monkeypatch):
    cache.clear()
    failures.clear()
    for name in [
        "CF_RERANKER",
        "CF_MODERATION_KEY",
        "CF_TRACE",
        "CF_GRAPH",
        "CF_CACHE_SECONDS",
        "CF_PROVIDERS",
    ]:
        monkeypatch.delenv(name, raising=False)
    monkeypatch.setenv("CF_AI_SECRET", "s" * 32)


def test_auth():
    assert client.get("/health").status_code == 401
    assert client.get("/health", headers=headers).status_code == 200
    assert (
        client.post(
            "/rank",
            headers=headers,
            json={"query": "RAG", "texts": ["Retrieval augmented generation"]},
        ).json()[0]["index"]
        == 0
    )


def test_fusion():
    assert (
        rank(
            Rank(
                query="postgres",
                texts=["nothing", "PostgreSQL", "postgres postgres"],
                atlas=[1, 1000],
            )
        )[0]
        == 1
    )
    assert rank(Rank(query="notfound", texts=["unrelated"])) == []


def test_graph(monkeypatch):
    monkeypatch.setenv("CF_GRAPH", "1")
    assert rank(
        Rank(
            query="developer",
            texts=["Developer at Acme", "Acme headquarters", "Elsewhere"],
        )
    ) == [0, 1]


def test_workflow():
    r = client.post(
        "/plan",
        headers=headers,
        json=dict(
            title="Engineer",
            strengths=[],
            gaps=["Redis"],
            questions=[],
            company="Example",
            approved=False,
        ),
    )
    assert (
        r.status_code == 200
        and "Redis" in r.json()["tasks"][0]
        and "source" not in r.json()
    )
    assert "tasks" not in asyncio.run(practice_plan("Developer", ["Python"], []))


def test_semantic(monkeypatch):
    class Vec:
        def __matmul__(self, other):
            return 0

    class Fake:
        def encode(self, parts, **kw):
            return [Vec()] * len(parts)

    monkeypatch.setattr("retrieval.encoder", lambda: Fake())
    assert len(semantic_chunks("x" * 360 + ". Second topic.")) == 2


def test_rerank(monkeypatch):
    class Model:
        def predict(self, pairs):
            return [0, 1]

    monkeypatch.setattr("retrieval.cross", lambda: Model())
    monkeypatch.setenv("CF_RERANKER", "test")
    assert rank(Rank(query="API", texts=["API", "API"])) == [1, 0]


def test_gateway(monkeypatch):
    monkeypatch.setenv(
        "CF_PROVIDERS",
        json.dumps(
            [
                {"model": "bad", "url": "https://a.test"},
                {
                    "model": "good",
                    "url": "https://b.test",
                    "input_per_million": 1,
                    "output_per_million": 2,
                },
            ]
        ),
    )
    monkeypatch.setenv("CF_CACHE_SECONDS", "60")
    hits = []

    def handler(req):
        hits.append(req.url.host)
        if req.url.host == "a.test":
            return httpx.Response(503)
        return httpx.Response(
            200,
            json={
                "choices": [
                    {
                        "message": {
                            "tool_calls": [
                                {
                                    "function": {
                                        "name": "submit_result",
                                        "arguments": '{"ok":true}',
                                    }
                                }
                            ]
                        }
                    }
                ],
                "usage": {"prompt_tokens": 5, "completion_tokens": 2},
            },
        )

    async def check():
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as c:
            for i in range(4):
                req = Request(
                    scope=str(i),
                    payload={},
                    system="test",
                    version="1",
                    schema_def={"type": "object", "required": ["ok"]},
                )
                response = await generate(req, c)
                assert response["cost"] == 9e-6
                assert (await generate(req, c))["cached"]

    asyncio.run(check())
    assert hits.count("a.test") == 6 and hits.count("b.test") == 4


def test_invalid_tool(monkeypatch):
    monkeypatch.setenv("CF_PROVIDERS", '[{"model":"bad","url":"https://a.test"}]')

    async def check():
        async with httpx.AsyncClient(
            transport=httpx.MockTransport(
                lambda r: httpx.Response(200, json={"choices": []})
            )
        ) as c:
            from fastapi import HTTPException

            with pytest.raises(HTTPException):
                await generate(
                    Request(
                        scope="a", payload={}, system="test", version="1", schema_def={}
                    ),
                    c,
                )

    asyncio.run(check())


def test_allowlisted_agent_outputs(monkeypatch):
    async def fake(req, client):
        values = {
            "supervisor-v1": {"indices": [99, 1, 1]},
            "learning-v1": {"tasks": ["Practice SQL"]},
            "interviewer-v1": {
                "question": "How do indexes work?",
                "criteria": ["Mention write cost"],
            },
        }
        return {"result": values[req.version]}

    monkeypatch.setattr("workflow.generate", fake)
    r = client.post(
        "/plan",
        headers=headers,
        json={
            "title": "Dev",
            "strengths": [],
            "gaps": ["Redis", "SQL"],
            "questions": [],
            "agent_scope": "demo",
        },
    )
    assert r.status_code == 200 and r.json()["focus"] == ["SQL"]
    assert r.json()["tasks"] == ["Practice SQL"] and "plan" not in r.json()


def test_stream(monkeypatch):
    import app as module

    monkeypatch.setenv("CF_PROVIDERS", '[{"model":"mock","url":"https://a.test"}]')
    original = httpx.AsyncClient

    def broker(req):
        return httpx.Response(
            200,
            text='data: {"choices":[{"delta":{"content":"Consider indexes."}}]}\n\ndata: [DONE]\n\n',
        )

    monkeypatch.setattr(
        module.httpx,
        "AsyncClient",
        lambda **kw: original(transport=httpx.MockTransport(broker)),
    )
    result = client.post(
        "/hint", headers=headers, json={"question": "How do I improve the query?"}
    )
    assert "Consider indexes." in result.text and "event: done" in result.text


def test_semantic_only_with_same_evidence(monkeypatch):
    import gateway

    class Unit:
        def __matmul__(self, other):
            return 1

    monkeypatch.setattr(gateway, "embed_query", lambda _: Unit())
    monkeypatch.setenv("CF_SEMANTIC_CACHE", "1")
    monkeypatch.setenv("CF_CACHE_SECONDS", "60")
    monkeypatch.setenv("CF_PROVIDERS", '[{"model":"mock","url":"https://a.test"}]')

    def handler(req):
        return httpx.Response(
            200,
            json={
                "choices": [
                    {
                        "message": {
                            "tool_calls": [
                                {
                                    "function": {
                                        "name": "submit_result",
                                        "arguments": "{}",
                                    }
                                }
                            ]
                        }
                    }
                ]
            },
        )

    async def check():
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as c:
            for q, passage, hit in [
                ("Who?", "A", False),
                ("Which person?", "A", True),
                ("Who?", "B", False),
            ]:
                r = Request(
                    scope="a",
                    payload={"data": {"question": q, "excerpts": [passage]}},
                    system="test",
                    version="1",
                    schema_def={"type": "object"},
                )
                assert (await generate(r, c))["cached"] == hit

    asyncio.run(check())


def test_research_resumes_checkpoint(monkeypatch):
    async def summary(self, url):
        assert url.endswith("/Example")
        return httpx.Response(200, json={"extract": "Example Co."})

    monkeypatch.setattr(httpx.AsyncClient, "get", summary)
    cp = {
        "question": "Saved question?",
        "criteria": ["Rubric"],
        "focus": [],
        "tasks": [],
    }
    r = client.post(
        "/plan",
        headers=headers,
        json={
            "title": "Research",
            "strengths": [],
            "gaps": [],
            "questions": [],
            "company": "Example",
            "approved": True,
            "checkpoint": cp,
        },
    )
    assert (
        r.json()["summary"] == "Example Co." and r.json()["question"] == cp["question"]
    )
