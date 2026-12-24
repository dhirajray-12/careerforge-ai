"""Bounded, per-request retrieval. The API supplies only the caller's active revisions."""

import os
import re
from collections import Counter, defaultdict
from functools import lru_cache
from math import log
from typing import Annotated

from pydantic import BaseModel, Field, StringConstraints


class Rank(BaseModel):
    query: str = Field(min_length=1, max_length=2000)
    texts: list[Annotated[str, StringConstraints(max_length=1200)]] = Field(
        max_length=2500
    )
    atlas: list[int] = Field(default_factory=list, max_length=32)


STOP = set(
    [
        "a",
        "an",
        "the",
        "for",
        "in",
        "of",
        "on",
        "to",
        "my",
        "me",
        "and",
        "is",
        "it",
        "are",
        "what",
        "which",
        "where",
        "who",
        "how",
        "this",
        "that",
        "with",
        "from",
        "do",
        "does",
        "tell",
        "about",
        "can",
        "you",
    ]
)
ALIASES = {
    "js": "javascript",
    "ts": "typescript",
    "k8s": "kubernetes",
    "ml": "machine learning",
    "ai": "artificial intelligence",
    "rag": "retrieval augmented generation",
    "postgres": "postgresql",
    "nodejs": "node.js",
    "reactjs": "react",
}


def words(s):
    return [
        w for w in re.findall(r"[\w+#]+(?:\.[\w]+)*", s.casefold()) if w not in STOP
    ]


def variants(query):
    tokens = words(query)
    expanded = " ".join(ALIASES.get(t, t) for t in tokens)
    return list(
        dict.fromkeys(
            [
                query,
                expanded,
                *re.split(r"\s+(?:and|versus|vs)\s+", query, flags=re.IGNORECASE),
            ]
        )
    )[:4]


def bm25(query, docs):
    if not docs:
        return []
    lengths = [sum(d.values()) for d in docs]
    avg = max(1, sum(lengths) / len(docs))
    scores = Counter()
    for w in set(words(query)):
        df = sum(w in d for d in docs)
        idf = log(1 + (len(docs) - df + 0.5) / (df + 0.5))
        for i, d in enumerate(docs):
            if d[w]:
                scores[i] += (
                    idf * d[w] * 2.5 / (d[w] + 1.5 * (0.25 + 0.75 * lengths[i] / avg))
                )
    return [i for i, _ in scores.most_common(30)]


@lru_cache(maxsize=1)
def encoder():
    from sentence_transformers import SentenceTransformer

    return SentenceTransformer(os.environ["CF_ENCODER"], local_files_only=True)


@lru_cache(maxsize=1)
def cross():
    from sentence_transformers import CrossEncoder

    return CrossEncoder(os.environ["CF_RERANKER"], local_files_only=True)


def rank(req: Rank):
    docs = [Counter(words(s)) for s in req.texts]
    variants_q = variants(req.query)
    lists = [bm25(q, docs) for q in variants_q]
    if req.atlas:
        lists.append(list(dict.fromkeys(i for i in req.atlas if 0 <= i < len(docs))))
    fused = Counter()
    for hits in lists:
        for pos, i in enumerate(hits, 1):
            fused[i] += 1 / (60 + pos)
    if os.getenv("CF_GRAPH") == "1":
        # One-hop expansion on shared named entities, only within this owner's candidates.
        edges = defaultdict(set)
        for i, s in enumerate(req.texts):
            for term in re.findall(r"\b[A-Z][\w.+#-]{2,}", s):
                if term.lower() not in STOP:
                    edges[term].add(i)
        seeds = dict(fused.most_common(5))
        for nodes in edges.values():
            if 1 < len(nodes) <= 8 and nodes.intersection(seeds):
                for i in nodes:
                    fused[i] += 0.1 * max(seeds.values()) / len(nodes)
    order = [i for i, _ in fused.most_common(24)]
    if os.getenv("CF_RERANKER") and order:
        scores = cross().predict([(req.query, req.texts[i]) for i in order])
        order = [i for _, i in sorted(zip(scores, order), reverse=True)]
    return order[:12]


def compress(query, text):
    spans = list(re.finditer(r"[^.!?\n]+(?:[.!?]+|\n|$)", text))
    chosen = bm25(query, [Counter(words(m.group())) for m in spans])[:3]
    if len(spans) <= 3 or not chosen:
        return text
    # Keep one contiguous excerpt so the API can verify it verbatim.
    return text[spans[min(chosen)].start() : spans[max(chosen)].end()].strip()


def semantic_chunks(text):
    parts = re.split(r"(?<=[.!?])\s+|\n+", text.strip())
    parts = [p[i : i + 850] for p in parts for i in range(0, len(p), 850)]
    if not parts or len(parts) > 512:
        return []
    vectors = encoder().encode(parts, normalize_embeddings=True)
    chunks = []
    for i, p in enumerate(parts):
        if (
            not i
            or len(chunks[-1]) + len(p) >= 850
            or (len(chunks[-1]) >= 350 and vectors[i] @ vectors[i - 1] < 0.35)
        ):
            chunks.append(p)
        else:
            chunks[-1] += " " + p
    return chunks
