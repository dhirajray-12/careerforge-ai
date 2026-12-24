"""Local-only concurrency smoke test, with synthetic data and no LLM calls."""

import asyncio, os, time
import httpx


async def main():
    async with httpx.AsyncClient(
        base_url="http://127.0.0.1:8901",
        trust_env=False,
        timeout=30,
        headers={"Authorization": "Bearer " + os.environ["CF_AI_SECRET"]},
    ) as client:

        async def once(i):
            t = time.monotonic()
            r = await client.post(
                "/rank",
                json={
                    "query": f"ticket{i}",
                    "texts": [f"Sample ticket{j}" for j in range(100)],
                },
            )
            r.raise_for_status()
            if r.json()[0]["index"] != i:
                raise ValueError("Unexpected source")
            return time.monotonic() - t

        ts = sorted(await asyncio.gather(*(once(i) for i in range(100))))
        print(
            f"{len(ts)} correct concurrent retrievals, p50 {ts[49]:.3f}s, p95 {ts[94]:.3f}s"
        )


if __name__ == "__main__":
    asyncio.run(main())
