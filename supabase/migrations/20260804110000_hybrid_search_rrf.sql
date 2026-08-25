-- Migration: Hybrid Search RPC using Reciprocal Rank Fusion (RRF)
-- Combines BM25 Sparse Lexical Search with pgvector Dense Cosine Similarity.

CREATE OR REPLACE FUNCTION match_questions_hybrid(
  query_text TEXT,
  query_embedding VECTOR(768),
  match_count INT DEFAULT 5,
  filter_category TEXT DEFAULT NULL,
  rrf_k INT DEFAULT 60
)
RETURNS TABLE (
  id UUID,
  text TEXT,
  category TEXT,
  similarity FLOAT
)
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public, extensions
AS $$
BEGIN
  RETURN QUERY
  WITH dense_candidates AS (
    SELECT 
      q.id,
      ROW_NUMBER() OVER (ORDER BY q.embedding <=> query_embedding) AS dense_rank
    FROM questions q
    WHERE q.embedding IS NOT NULL
      AND q.is_shareable = TRUE
      AND q.deleted_at IS NULL
      AND (filter_category IS NULL OR q.category = filter_category)
    ORDER BY q.embedding <=> query_embedding
    LIMIT 25
  ),
  sparse_candidates AS (
    SELECT 
      q.id,
      ROW_NUMBER() OVER (
        ORDER BY ts_rank(to_tsvector('english', q.text), websearch_to_tsquery('english', query_text)) DESC
      ) AS sparse_rank
    FROM questions q
    WHERE q.deleted_at IS NULL
      AND q.is_shareable = TRUE
      AND (filter_category IS NULL OR q.category = filter_category)
      AND to_tsvector('english', q.text) @@ websearch_to_tsquery('english', query_text)
    LIMIT 25
  ),
  combined_scores AS (
    SELECT 
      COALESCE(d.id, s.id) AS question_id,
      COALESCE(1.0 / (rrf_k + d.dense_rank), 0.0) + 
      COALESCE(1.0 / (rrf_k + s.sparse_rank), 0.0) AS rrf_score
    FROM dense_candidates d
    FULL OUTER JOIN sparse_candidates s ON d.id = s.id
  )
  SELECT 
    q.id,
    q.text,
    q.category,
    c.rrf_score::FLOAT AS similarity
  FROM combined_scores c
  JOIN questions q ON q.id = c.question_id
  ORDER BY c.rrf_score DESC
  LIMIT match_count;
END;
$$;

COMMENT ON FUNCTION match_questions_hybrid IS
  'Performs hybrid search combining BM25 keyword matching and pgvector similarity via Reciprocal Rank Fusion (RRF).';
