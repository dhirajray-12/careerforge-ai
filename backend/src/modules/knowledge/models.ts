import { Schema, model } from "mongoose";

const owner = {
  type: Schema.Types.ObjectId,
  required: true,
  index: true,
} as const;
const document = new Schema(
  {
    owner,
    title: { type: String, required: true },
    filename: { type: String, required: true },
    revision: { type: Number, required: true },
    format: {
      type: String,
      enum: ["pdf", "docx", "txt", "md"],
      required: true,
    },
    status: {
      type: String,
      enum: ["pending", "ready", "failed"],
      required: true,
    },
    reason: String,
    sourceResume: { type: Schema.Types.ObjectId },
    chunkCount: Number,
    file: { type: Buffer, select: false },
  },
  { timestamps: true },
);
export const KnowledgeDocument = model("KnowledgeDocument", document);

const chunk = new Schema(
  {
    owner,
    document: { type: Schema.Types.ObjectId, required: true },
    revision: { type: Number, required: true },
    ordinal: { type: Number, required: true },
    text: { type: String, required: true },
    vector: { type: [Number], default: undefined, select: false },
    embeddingKey: String,
  },
  { timestamps: true, collection: "knowledgechunks" },
);
chunk.index(
  { owner: 1, document: 1, revision: 1, ordinal: 1 },
  { unique: true },
);
export const KnowledgeChunk = model("KnowledgeChunk", chunk);

const citationSchema = new Schema(
  {
    chunkId: { type: String, required: true },
    documentId: { type: String, required: true },
    revision: { type: Number, required: true },
    ordinal: { type: Number, required: true },
    title: { type: String, required: true },
  },
  { _id: false },
);

const turnSchema = new Schema(
  {
    requestId: { type: String, required: true },
    question: { type: String, required: true },
    answer: { type: String, required: true },
    citations: [citationSchema],
    documentIds: { type: [String], default: undefined },
    retrieval: { type: String, enum: ["atlas", "lexical"], required: true },
    mode: { type: String, enum: ["ai", "extractive"], required: true },
    createdAt: { type: Date, required: true },
    feedback: { type: String, enum: ["helpful", "unhelpful", null] },
  },
  { _id: false },
);

const conversation = new Schema(
  {
    owner,
    title: { type: String, required: true },
    turns: [turnSchema],
    busyId: String,
    busyUntil: Date,
  },
  { timestamps: true },
);
conversation.index({ owner: 1, updatedAt: -1, _id: -1 });
export const KnowledgeConversation = model(
  "KnowledgeConversation",
  conversation,
);

export async function deleteKnowledgeData(userId: string) {
  const filter = { owner: userId };
  await Promise.all([
    KnowledgeConversation.deleteMany(filter),
    KnowledgeDocument.deleteMany(filter),
    KnowledgeChunk.deleteMany(filter),
  ]);
}

export async function deleteImportedResumes(
  owner: string,
  sourceResume: string,
) {
  const documents = await KnowledgeDocument.find({ owner, sourceResume })
    .select("_id")
    .lean();
  const ids = documents.map((document) => document._id);
  if (!ids.length) return;
  await KnowledgeDocument.deleteMany({ owner, _id: { $in: ids } });
  await KnowledgeChunk.deleteMany({ owner, document: { $in: ids } });
}
