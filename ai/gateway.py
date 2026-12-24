"""Private OpenAI-compatible gateway. No user supplied endpoints, keys or arbitrary tools."""

import asyncio
import hashlib
import json
import logging
import os
import time
from collections import OrderedDict
from functools import lru_cache
from urllib.parse import urlparse

import httpx
import jsonschema
from fastapi import HTTPException
from pydantic import BaseModel, Field


class Request(BaseModel):
    scope: str = Field(min_length=1, max_length=128)
    system: str = Field(max_length=12000)
    payload: dict
    schema_def: dict
    version: str = Field(max_length=96)


class Provider(BaseModel):
    url: str
    model: str
    key_env: str = ""
    input_per_million: float | None = Field(default=None, ge=0)
    output_per_million: float | None = Field(default=None, ge=0)


def providers():
    items = [
        Provider.model_validate(v) for v in json.loads(os.getenv("CF_PROVIDERS", "[]"))
    ]
    for item in items:
        parsed = urlparse(item.url)
        if parsed.scheme != "https" and not (
            parsed.scheme == "http"
            and parsed.hostname in ("localhost", "127.0.0.1", "::1")
        ):
            raise ValueError("Model endpoint must use HTTPS or loopback")
    return items[:3]


def headers(p):
    if p.key_env and not os.getenv(p.key_env):
        raise HTTPException(503, "Missing provider credentials")
    return {"Authorization": "Bearer " + os.environ[p.key_env]} if p.key_env else {}


cache = OrderedDict()
failures = {}
logger = logging.getLogger("uvicorn.error")


@lru_cache(maxsize=1)
def tracer():
    from langfuse import get_client

    return get_client()


def record(metrics):
    logger.info("%s", json.dumps(metrics))
    if os.getenv("CF_TRACE") == "1":
        try:
            with tracer().start_as_current_observation(
                name="structured-generation", as_type="generation"
            ) as span:
                span.update(model=metrics["model"], metadata=metrics)
        except Exception:
            logger.warning("Trace export unavailable")


def cache_id(req, configs):
    raw = [req.model_dump(), [p.model_dump() for p in configs]]
    return hashlib.sha256(json.dumps(raw, sort_keys=True).encode()).digest()


async def moderate(client, content):
    if not os.getenv("CF_MODERATION_KEY"):
        return
    try:
        r = await client.post(
            "https://api.openai.com/v1/moderations",
            json={"model": "omni-moderation-latest", "input": content},
            headers={"Authorization": "Bearer " + os.environ["CF_MODERATION_KEY"]},
        )
        r.raise_for_status()
        if r.json()["results"][0]["flagged"]:
            raise HTTPException(422, "Content blocked")
    except (httpx.HTTPError, ValueError, KeyError, IndexError, TypeError) as err:
        raise HTTPException(503, "Moderation unavailable") from err


def embed_query(text):
    from retrieval import encoder

    return encoder().encode(text, normalize_embeddings=True)


async def generate(req, client):
    configs = providers()
    started = time.monotonic()
    key = cache_id(req, configs)
    ttl = min(300, int(os.getenv("CF_CACHE_SECONDS", "0")))
    for expired in [
        k for k, (deadline, _, _, _) in cache.items() if deadline <= started
    ]:
        cache.pop(expired, None)
    if ttl > 0 and key in cache and cache[key][0] > started:
        return dict(cache[key][1], input=0, output=0, cost=0, cached=True)
    raw = json.dumps(req.payload, ensure_ascii=False)
    await moderate(client, raw)
    group = embedding = None
    data = req.payload.get("data")
    if (
        ttl > 0
        and os.getenv("CF_SEMANTIC_CACHE") == "1"
        and isinstance(data, dict)
        and data.get("excerpts")
        and data.get("question")
    ):
        # Scope, task, schema, provider config and every passage must still match exactly.
        base = req.model_copy(deep=True)
        context = base.payload["data"]
        question = context.pop("question")
        query = context.pop("contextualQuery", question)
        group = cache_id(base, configs)
        embedding = await asyncio.to_thread(embed_query, question + " " + query)
        for deadline, response, signature, vector in list(cache.values()):
            if (
                signature == group
                and deadline > time.monotonic()
                and vector @ embedding >= 0.985
            ):
                return dict(response, input=0, output=0, cost=0, cached=True)
    for p in configs:
        circuit = (p.url, p.model)
        count, until = failures.get(circuit, (0, 0))
        if time.monotonic() < until:
            continue
        params = {
            "model": p.model,
            "messages": [
                {"role": "system", "content": req.system},
                {"role": "user", "content": raw},
            ],
            "max_tokens": 1600,
            "tools": [
                {
                    "type": "function",
                    "function": {"name": "submit_result", "parameters": req.schema_def},
                }
            ],
            "tool_choice": {"type": "function", "function": {"name": "submit_result"}},
        }
        for attempt in range(2):
            try:
                r = await client.post(p.url, headers=headers(p), json=params)
                r.raise_for_status()
                body = r.json()
                call = body["choices"][0]["message"]["tool_calls"][0]["function"]
                if call["name"] != "submit_result":
                    raise ValueError()
                result = json.loads(call["arguments"])
                jsonschema.validate(result, req.schema_def)
                await moderate(client, json.dumps(result))
                usage = body.get("usage") or {}
                a, b = (
                    int(usage.get("prompt_tokens", 0)),
                    int(usage.get("completion_tokens", 0)),
                )
                price = None
                if (
                    p.input_per_million is not None
                    and p.output_per_million is not None
                    and "completion_tokens" in usage
                    and "prompt_tokens" in usage
                ):
                    price = (a * p.input_per_million + b * p.output_per_million) / 1e6
                metrics = dict(
                    model=p.model,
                    version=req.version,
                    input=a,
                    output=b,
                    cost=price,
                    latency_ms=round((time.monotonic() - started) * 1000),
                    cached=False,
                )
                failures.pop(circuit, None)
                record(metrics)
                response = dict(metrics, result=result)
                if ttl > 0:
                    cache[key] = (started + ttl, response, group, embedding)
                    while len(cache) > 128:
                        cache.popitem(last=False)
                return response
            except httpx.HTTPStatusError as err:
                if err.response.status_code not in (408, 429, 500, 502, 503, 504):
                    break
            except httpx.TransportError:
                pass
            except (
                ValueError,
                IndexError,
                KeyError,
                TypeError,
                jsonschema.ValidationError,
            ):
                break
            if attempt == 0:
                await asyncio.sleep(0.15)
        count += 1
        failures[circuit] = (count, time.monotonic() + 30 if count >= 3 else 0)
    raise HTTPException(503, "No usable provider response")
