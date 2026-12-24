"""Offline, deterministic retrieval smoke set plus opt-in answer-level evaluation."""

import argparse
import json
import statistics
from pathlib import Path

from retrieval import Rank, rank


def cases():
    stacks = [
        "TypeScript",
        "Redis",
        "PostgreSQL",
        "JavaScript",
        "Kubernetes",
        "Python",
        "React",
        "MongoDB",
        "Node.js",
        "Flutter",
    ]
    roles = [
        "backend",
        "frontend",
        "mobile",
        "data",
        "platform",
        "infra",
        "support",
        "tools",
        "automation",
        "quality",
    ]
    corpus = [
        f"The {r} team uses {s} for project CF{i:02d}{j:02d}."
        for i, r in enumerate(roles)
        for j, s in enumerate(stacks)
    ]
    for i, r in enumerate(roles):
        for j, s in enumerate(stacks):
            yield corpus, f"Which project uses {s} on the {r} team?", 10 * i + j
            yield corpus, f"What stack is used on CF{i:02d}{j:02d}?", 10 * i + j


def benchmark():
    ranks = []
    for corpus, q, expected in cases():
        indices = rank(Rank(query=q, texts=corpus))
        ranks.append(indices.index(expected) + 1 if expected in indices else 0)
    result = {
        "cases": len(ranks),
        "recall_at_5": statistics.mean(0 < r <= 5 for r in ranks),
        "mrr_at_12": statistics.mean(1 / r if r else 0 for r in ranks),
    }
    print(json.dumps(result))
    if min(result["recall_at_5"], result["mrr_at_12"]) < 0.9:
        raise SystemExit("Retrieval regression")


def judge(path, engine):
    rows = [json.loads(x) for x in Path(path).read_text().splitlines() if x.strip()]
    if not rows:
        raise ValueError("Include at least one reviewed record")
    if engine == "deepeval":
        from deepeval.metrics import FaithfulnessMetric
        from deepeval.test_case import LLMTestCase

        scores = []
        for r in rows:
            metric = FaithfulnessMetric(threshold=0.85, include_reason=False)
            metric.measure(
                LLMTestCase(
                    input=r["question"],
                    actual_output=r["answer"],
                    retrieval_context=r["contexts"],
                )
            )
            scores.append(metric.score)
    else:
        from ragas import EvaluationDataset, evaluate
        from ragas.metrics import Faithfulness

        dataset = EvaluationDataset.from_list(
            [
                dict(
                    user_input=r["question"],
                    response=r["answer"],
                    retrieved_contexts=r["contexts"],
                )
                for r in rows
            ]
        )
        results = evaluate(dataset, metrics=[Faithfulness()], raise_exceptions=True)
        scores = [row["faithfulness"] for row in results.scores]
    score = statistics.mean(scores)
    print(json.dumps({"records": len(rows), "mean_faithfulness": score}))
    if not score >= 0.85:
        raise SystemExit("Faithfulness regression")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--judge", choices=["ragas", "deepeval"])
    parser.add_argument("--approved-data")
    args = parser.parse_args()
    if args.judge:
        if not args.approved_data:
            parser.error("--approved-data is required for external judges")
        judge(args.approved_data, args.judge)
    else:
        benchmark()
