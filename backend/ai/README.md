# AI module
The API uses TF-IDF vectors and cosine similarity over the actual `syllabus` field stored for each exam. Sentence Transformer support is intentionally optional so the base project runs without downloading a large model; install `sentence-transformers` and add a model loader to compare embeddings in production.
