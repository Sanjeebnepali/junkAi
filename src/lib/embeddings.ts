import "server-only";
import { gemini } from "@/lib/gemini";
import { hashText, getCachedEmbedding, setCachedEmbedding } from "@/lib/embedding-cache";

const EMBEDDING_MODEL = "gemini-embedding-001";
const EMBEDDING_DIMENSIONS = 768;

export async function generateEmbedding(text: string): Promise<number[]> {
  const hash = hashText(text);

  // Check SHA-256 cache first
  const cachedVector = await getCachedEmbedding(hash);
  if (cachedVector) {
    return cachedVector;
  }

  const response = await gemini.models.embedContent({
    model: EMBEDDING_MODEL,
    contents: text,
    config: { outputDimensionality: EMBEDDING_DIMENSIONS },
  });

  const values = response.embeddings?.[0]?.values;
  if (!values) {
    throw new Error("Gemini returned no embedding values");
  }

  // Save to cache for future requests
  await setCachedEmbedding(hash, values);

  return values;
}

/** Postgres/pgvector expects embeddings as a literal string, e.g. "[0.1,0.2,...]". */
export function toPgVector(embedding: number[]): string {
  return `[${embedding.join(",")}]`;
}
