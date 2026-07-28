import "server-only";
import { gemini } from "@/lib/gemini";

const EMBEDDING_MODEL = "gemini-embedding-001";
const EMBEDDING_DIMENSIONS = 768;

export async function generateEmbedding(text: string): Promise<number[]> {
  const response = await gemini.models.embedContent({
    model: EMBEDDING_MODEL,
    contents: text,
    config: { outputDimensionality: EMBEDDING_DIMENSIONS },
  });

  const values = response.embeddings?.[0]?.values;
  if (!values) {
    throw new Error("Gemini returned no embedding values");
  }

  return values;
}

/** Postgres/pgvector expects embeddings as a literal string, e.g. "[0.1,0.2,...]". */
export function toPgVector(embedding: number[]): string {
  return `[${embedding.join(",")}]`;
}
