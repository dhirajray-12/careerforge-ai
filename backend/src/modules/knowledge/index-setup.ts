import mongoose from "mongoose";
import { parseSettings } from "../../config/env.js";
import { KnowledgeChunk } from "./models.js";

const config = parseSettings(process.env);
if (!config.KNOWLEDGE_VECTOR_INDEX)
  throw new Error("Configure KNOWLEDGE_VECTOR_INDEX in backend/.env.");
await mongoose.connect(config.MONGODB_URI, { serverSelectionTimeoutMS: 8000 });
try {
  await KnowledgeChunk.init();
  const collection = mongoose.connection.db!.collection("knowledgechunks");
  const name = config.KNOWLEDGE_VECTOR_INDEX;
  const existing = await collection.listSearchIndexes(name).toArray();
  if (existing.length) {
    console.log(
      "Index already exists. Status:",
      "status" in existing[0] ? existing[0].status : "unknown",
    );
  } else {
    await collection.createSearchIndex({
      name,
      type: "vectorSearch",
      definition: {
        fields: [
          {
            type: "vector",
            path: "vector",
            numDimensions: config.KNOWLEDGE_VECTOR_DIMENSIONS,
            similarity: "cosine",
          },
          { type: "filter", path: "owner" },
          { type: "filter", path: "document" },
          { type: "filter", path: "embeddingKey" },
        ],
      },
    });
    console.log("Index creation requested. Wait for Atlas to report READY.");
  }
} finally {
  await mongoose.disconnect();
}
