# GraphRAG for ITS Academic Regulations

Final Report, Knowledge-Based Systems Engineering (RSBP)

Knowledge source: ITS Rector Regulation No. 33 of 2025 on Academic Regulations (*Peraturan Rektor ITS Nomor 33 Tahun 2025 tentang Peraturan Akademik*)

Terminology: the regulation is in Indonesian. In this report *BAB* = chapter, *Pasal* = article, *Ayat* = clause (numbered paragraph), *sks* = semester credit units, *IPS* = semester GPA, *IPK* = cumulative GPA. Node labels and relationship types in the graph keep their Indonesian names (`Pasal`, `MERUJUK_KE`, ...). Figure labels are in Indonesian.

---

## 1. Introduction

### 1.1 Background

The ITS academic regulation is a 56-page scanned PDF: 14 chapters, 91 articles, and hundreds of clauses that reference each other ("as referred to in Article 29 paragraph (2)"). A student who wants to know, for example, how many credits they may take or how long a leave of absence may last has to read and connect several articles themselves.

A plain LLM chatbot is not suitable for this problem. An LLM can answer confidently but wrongly (hallucination), does not cite the legal basis, and does not know the 2025 version of the regulation. The system is therefore built as a **knowledge-based system**: the regulation's knowledge is acquired, validated, and represented explicitly as a *knowledge graph*. The LLM is used only as a language interface that phrases answers from the retrieved articles, never as the source of truth.

### 1.2 Goals

1. Acquire the content of the regulation from a scanned PDF as structured knowledge (chapters, articles, clauses, cross-references) and **prove** that the result is correct.
2. Represent that knowledge as a knowledge graph in Neo4j.
3. Answer natural-language questions through retrieval from the graph (GraphRAG), always with the source articles.
4. Answer exact numeric rules (credit limits) with a rule engine (Z3), without an LLM.
5. Measure retrieval and answer quality quantitatively.

### 1.3 Scope

One document: ITS Rector Regulation No. 33 of 2025. The graph schema already supports multiple documents and version relationships (`MENGGANTIKAN`, "replaces"), so other regulations can be added without changing the design.

---

## 2. System architecture

![System pipeline](figures/01_pipeline.png)

*Figure 1. The system's two flows. (A) Building the knowledge graph runs once; every stage is validated. (B) Answering a question runs per request.*

| Component | Technology | Role |
|---|---|---|
| Text extraction | PyMuPDF | Reads the OCR text layer of the scanned PDF |
| Parser + corrections | Python (regex), `data/corrections/PR33-2025.json` | Splits text into chapter > article > clause, detects references, fixes OCR errors |
| Knowledge graph | Neo4j (Desktop for development, AuraDB for production) | Stores nodes, relationships, constraints, full-text index, vector index |
| Embedding | `intfloat/multilingual-e5-small` (384 dimensions) | Semantic search over articles |
| LLM | Open-weight model via Groq (development), Claude Haiku (production) | Phrases answers from the context; writes Cypher in `cypher` mode |
| Rule engine | Z3 (SMT solver) | Exact numeric rules, e.g. the credit limit by IPS |
| Application | FastAPI + Next.js, deployed on Vercel | Chat, source articles, subgraph view, credit calculator |

The design principle: **every fact in an answer must be traceable to a `Pasal` node in the graph**. Knowledge that is exact and numeric is taken out of the LLM entirely and handed to the rule engine.

---

## 3. Knowledge acquisition

### 3.1 Source and challenges

The regulation PDF is a scan with an OCR text layer. Extraction produces 2,715 lines of text. Problems found:

- **OCR character errors**: "Sam semester" (*Satu semester*), "baths waktu studi" (*batas*), "Pasa18" (*Pasal 8*), "DAB III" (*BAB III*), "mahasiswa barn" (*baru*).
- **Broken structure**: clause numbers "(1)", "(2)" detached from their sentence and appearing elsewhere on the page.
- **Shattered tables**: the credit-limit tables (Articles 51, 53, 54), grade conversion (Article 68), language scores (Article 71), and graduation honours (Article 77) are read as unordered fragments of numbers.
- **References split across lines**: "...dalam" / "Pasal 12" / "ayat (1)" can be read as a new article heading.

![OCR correction example](figures/06_ocr_contoh.png)

*Figure 2. Article 32 as an example: the PDF page image, the raw OCR text, and the final result after parser + corrections.*

### 3.2 Parser

`kg/parse_pdf.py` reads line by line with the following rules.

1. Remove noise: page numbers, the "SALINAN" stamp, OCR specks.
2. Repair headings broken by OCR (`Pasa18` → `Pasal 8`, `BAB N` → `BAB IV`).
3. Recognise chapters, parts, paragraphs, and articles. An article heading is accepted only if **its number is sequential** (N+1 or N+2). This way a "Pasal 12" that is part of a wrapped reference is not treated as a new article.
4. Join broken lines into paragraphs, then split by clause marker `(n)`.
5. Detect cross-references with the regexes `Pasal N` and `Pasal N sampai dengan Pasal M` ("Article N to Article M"), then drop references to other legislation (laws, government regulations, etc.) and self-references.

### 3.3 Auditable manual corrections

OCR corrections are never made by editing the JSON output. All corrections are stored in `data/corrections/PR33-2025.json` and **re-applied every time the parser runs**, so that:

- every change to the original text is recorded and can be reviewed in git;
- the parser can be re-run at any time with the same result;
- corrections that no longer match (stale) raise a warning.

| Type of correction | Count |
|---|---|
| Articles fully retyped from the page image | 60 articles |
| Specific word fixes per article | 74 fixes in 13 articles |
| Global phrases (applied to all articles) | 16 phrases |
| Chapter titles | 1 |

Retyped articles are always checked against the **PDF page image**, not memory, including keeping typos that exist in the original document.

![OCR correction statistics](figures/07_ocr_koreksi.png)

*Figure 3. Share of text changed between raw OCR and final text, per article. Mean 1.67% (median 0.81%). The largest shares are in articles with tables (Articles 53, 54, 68, 71, 77) and in Article 40, which is short, so a few wrong words already give a large share.*

### 3.4 Acquisition result

| Element | Count |
|---|---|
| Chapters (BAB) | 14 |
| Articles (Pasal) | 91 |
| Clauses (Ayat) | 358 |
| Cross-references between articles | 28 |

---

## 4. Knowledge representation

### 4.1 Graph schema

![Graph schema](figures/02_schema.png)

*Figure 4. Knowledge graph schema.*

| Node | Main properties | Example id |
|---|---|---|
| `Dokumen` (document) | id, judul (title), tahun (year) | `PR33-2025` |
| `Bab` (chapter) | id, nomor, judul | `PR33-2025:BAB-IV` |
| `Pasal` (article) | id, nomor, isi (text), bagian_judul, embedding | `PR33-2025:P33` |
| `Ayat` (clause) | id, nomor, isi | `PR33-2025:P33:A4` |
| `Konsep` (concept) | nama | (next stage) |

| Relationship | Meaning |
|---|---|
| `(:Ayat)-[:BAGIAN_DARI]->(:Pasal)-[:BAGIAN_DARI]->(:Bab)-[:BAGIAN_DARI]->(:Dokumen)` | Document hierarchy ("part of") |
| `(:Pasal)-[:MERUJUK_KE]->(:Pasal)` | An article that mentions another article ("refers to") |
| `(:Pasal)-[:MENGATUR]->(:Konsep)` | Concept regulated by an article (next stage) |
| `(:Dokumen)-[:MENGGANTIKAN]->(:Dokumen)` | A new regulation version replaces the old one |

Design decisions:

- **Deterministic ids** (`PR33-2025:P33:A4`) and a **unique constraint** on every id. As a result the loader uses `MERGE` and is idempotent: running it many times gives the same result (shown in section 6.3).
- **Text is stored at two levels.** Articles hold the full text (for LLM context and embeddings); clauses hold the text per clause (for precise answers such as "Article 33 clause 4").
- **References are modelled as relationships, not text.** This is what separates GraphRAG from plain RAG: a referenced article can be retrieved even when its text does not resemble the question.

![Graph excerpt](figures/04_hierarki_contoh.png)

*Figure 5. An excerpt of the graph in Chapter IV. Article 33 (Intermediate Semester) has 6 clauses and refers to Article 29 (an academic year consists of 2 regular semesters and 1 intermediate semester).*

![Reference network](figures/03_rujukan_network.png)

*Figure 6. All MERUJUK_KE relationships. Article 8 (class types) is referenced most, by Articles 9 to 14, each of which describes one class type.*

![Nodes per chapter](figures/05_jumlah_per_bab.png)

*Figure 7. Distribution of articles and clauses per chapter.*

The same graph seen directly in Neo4j Browser:

![Neo4j: Chapter IX hierarchy](figures/18_neo4j_hierarki_bab9.png)

*Figure 7a. Neo4j Browser: Chapter IX with its 4 articles (72–75) and 17 clauses, connected to the document through `BAGIAN_DARI`. The counts match the parsed JSON.*

![Neo4j: reference network](figures/19_neo4j_rujukan.png)

*Figure 7b. Neo4j Browser: all `MERUJUK_KE` relationships, 28 relationships among 36 articles, the same as Figure 6.*

Note: `CALL db.schema.visualization()` in Neo4j shows relationships that do not exist, such as Pasal→Pasal `BAGIAN_DARI` or Ayat→Dokumen. That procedure merges all labels that use the same relationship type. Querying the data directly shows only 4 relationship patterns, exactly as in the schema: Ayat→Pasal (358), Pasal→Bab (91), Bab→Dokumen (14), and Pasal→Pasal `MERUJUK_KE` (28).

### 4.2 Embeddings

Each article gets an embedding of the text `"Pasal N (chapter title): text"` from `multilingual-e5-small` (384 dimensions, normalised, prefix `passage:` for articles and `query:` for questions). The embedding is stored as a node property and indexed with a cosine vector index in Neo4j, so semantic search and graph traversal run in one database.

---

## 5. Inference and explanation

### 5.1 Three retrieval modes

| Mode | How it works | Best for |
|---|---|---|
| `vector` | The 5 articles whose embeddings are most similar to the question | Topical questions; the "plain RAG" baseline |
| `hybrid` | The `vector` result, expanded through the graph: referenced articles (`MERUJUK_KE`) and, once concepts are loaded, articles that regulate the same concept | Answers spread across articles that reference each other |
| `cypher` | The LLM writes a read-only Cypher query from the question, which is run against the graph | Structural questions: counts, lists, "which articles refer to..." |

### 5.2 Composing the answer

The retrieved articles are assembled into a context, and the LLM is instructed to answer **only** from the context, cite the article number for every claim, and say "not found" if the answer is absent. If retrieval returns nothing, the LLM is not called at all.

### 5.3 Z3 rule engine

The per-semester credit limit (Article 51 clause 2) is modelled as a logical knowledge base:

```
(IPS < 2.50)          → max_sks = 18
(2.50 ≤ IPS < 3.00)   → max_sks = 20
(3.00 ≤ IPS < 3.50)   → max_sks = 22
(IPS ≥ 3.50)          → max_sks = 24
```

For a given IPS, Z3 finds a value of `max_sks` and then checks **entailment**: whether knowledge base ∧ (max_sks ≠ that value) has no model (UNSAT). An answer is returned only if the value is uniquely determined. Z3 is also used to detect conflicts between sources (unsat core).

### 5.4 Explanation

Every answer in the application comes with:

1. the source articles **actually cited** in the answer, separated from other articles that were retrieved;
2. the full article text, clause by clause;
3. a subgraph view: the source articles, their parent chapter, and the articles they reference;
4. the Cypher query that was run (`cypher` mode);
5. a "rule engine" label for answers from Z3.

The web application is available at https://its-academic-graphrag.vercel.app (FastAPI backend, Neo4j AuraDB). Users can choose hybrid, vector, or cypher mode. The interface is in Indonesian, for ITS students.

![App start screen](figures/13_app_beranda.png)

*Figure 8a. The app's start screen with example questions and the retrieval mode picker.*

![Rule engine answer](figures/14_app_jawaban_sks.png)

*Figure 8b. A credit-limit question. The box "Rule engine · deterministic result" comes from Z3 (IPS 2.40 → 18 credits, Article 51 clause 2), without an LLM. Below it, the LLM explains the rules for other study levels, with the reasoning path and source articles.*

![Leave answer](figures/15_app_jawaban_cuti.png)

*Figure 8c. An answer about the requirements for academic leave. Each point cites its article and clause (Article 74), and the cited sources are separated from other retrieved articles.*

![Other retrieved articles](figures/16_app_pasal_diambil.png)

*Figure 8d. Other retrieved articles with their similarity scores. Article 69 is labelled "via reference" because it came in through the `MERUJUK_KE` relationship from Article 75 (hybrid graph expansion), not through vector similarity.*

![Answer subgraph](figures/17_app_subgraf.png)

*Figure 8e. The answer subgraph: source articles, their parent chapter, and one-hop references (Article 75 → 58 and 69).*

---

## 6. Knowledge validation: how we know the result is correct

Validation is done stage by stage. Each stage is compared with a source that is **independent** of the stage itself: parsed text is checked against the PDF image, the graph contents against the JSON, and Cypher query results against a plain Python computation over the JSON. All automatic checks are in `report/scripts/` and can be re-run.

### 6.1 Parsing validation (`validate_parse.py`)

| Check | Result |
|---|---|
| Parser is reproducible: re-running parser + corrections gives JSON **identical** to the one in use | Pass |
| Article numbers complete and sequential (1 to 91, no gaps) | Pass |
| Chapters I to XIV in order, every chapter has a title | Pass |
| No empty articles | Pass |
| Clause numbers in every article run 1, 2, 3, ... (358 clauses) | Pass |
| Clause ids unique | Pass |
| All references point to existing articles; no self-references | Pass |
| No stale corrections (corrections whose original text is no longer found) | Pass (0 warnings) |

These structural checks are effective because the regulation has strict numbering. An OCR error in an article heading or clause number shows up immediately as a missing or skipped number.

**Content verification** was done by hand: 60 articles with heavy OCR damage were retyped while reading the PDF page image. The remaining articles were read to find word errors (74 fixes).

### 6.2 Cross-reference audit

The `MERUJUK_KE` relationship is the part of the graph that matters most for hybrid mode, so it was audited in full:

- **Precision 28/28 (100%)**: every relationship was read together with its source sentence (full table in `report/results/rujukan_audit.md`). Example: Article 33 → Article 29 comes from the sentence "Semester Antara sebagaimana diatur dalam Pasal 29 ayat (2)..." ("The Intermediate Semester as regulated in Article 29 paragraph (2)...").
- **Recall 100%**: every occurrence of the word "pasal" in the whole text (including broken OCR forms such as "Pasa1") was checked. None was missed by the reference regex.

### 6.3 Knowledge graph validation (`validate_kg.py`)

The contents of Neo4j are compared with the parsed JSON. **29 of 29 checks pass.**

| Group | Check | Result |
|---|---|---|
| Completeness | Counts of Dokumen, Bab, Pasal, Ayat nodes and BAGIAN_DARI, MERUJUK_KE relationships in the graph equal the JSON (1 / 14 / 91 / 358 nodes; 14 + 91 + 358 BAGIAN_DARI; 28 MERUJUK_KE) | 8/8 pass |
| Integrity | Every article has exactly 1 parent chapter; every clause exactly 1 parent article; every chapter is linked to the document; the `bab` property of each article matches its parent chapter; no orphan nodes | 5/5 pass, 0 violations |
| Content | Text of the 91 articles and 358 clauses in the graph is **identical character by character** to the JSON; the set of MERUJUK_KE relationships is identical | 3/3 pass |
| Embeddings | All 91 articles have an embedding, uniform dimension 384, vector length = 1.0000, vector index ONLINE | 4/4 pass |
| Idempotence | Loader re-run on an already populated graph: node and relationship counts do not change | Pass |

### 6.4 Query validation

**Competency questions.** Structural questions are answered twice, with Cypher in Neo4j and with plain Python over the JSON, and compared:

| Question | Compared | Result |
|---|---|---|
| How many articles in each chapter? | 14 chapters | Identical |
| How many clauses in each article? | 80 articles that have clauses | Identical |
| Which articles refer to article X? | 12 target articles | Identical |

**Read-only queries.** `cypher` mode runs queries written by the LLM, so it must be guaranteed that such a query cannot modify the graph. There are two layers of protection, and both were tested:

| Test | Layer | Result |
|---|---|---|
| `CREATE (x:Uji) RETURN x` | `WRITE_PATTERN` regex | Rejected |
| `MATCH (p:Pasal) SET p.isi = 'x' RETURN p` | `WRITE_PATTERN` regex | Rejected |
| `MATCH (n) DETACH DELETE n` | `WRITE_PATTERN` regex | Rejected |
| A `CREATE` query sent directly through a Neo4j read transaction (bypassing the regex) | Neo4j `execute_read` | Rejected by the server (`ClientError`) |
| After all tests, was any `Uji` node written? | | None |

---

## 7. Retrieval evaluation

### 7.1 Test data

The test set `eval/questions.jsonl` contains 54 questions (in Indonesian). Each question has an answer key and key articles that were **checked against the article text**: the keywords in each answer key are automatically verified to appear in its key articles.

| Category | Count | Content | Used for |
|---|---|---|---|
| factual (*faktual*) | 20 | A direct fact from one article ("how many weeks is a regular semester?") | Retrieval + answers |
| rule (*aturan*) | 10 | A rule with conditions or numbers ("max credits if IPS is 3.2?") | Retrieval + answers |
| paraphrase (*parafrase*) | 8 | Everyday student language that uses different words from the article ("can I switch majors?") | Retrieval + answers |
| multi-article (*multi-pasal*) | 6 | The answer is spread over 2 to 3 articles that reference each other | Retrieval + answers |
| structural (*struktural*) | 6 | Questions about document structure ("which articles refer to Article 8?") | `cypher` mode |
| out of scope (*luar cakupan*) | 4 | Things not regulated (tuition fee, the rector's name) | Refusal test |

### 7.2 Methods compared and metrics

- **Keyword (BM25)**: Lucene full-text index in Neo4j, a baseline without semantics.
- **Vector**: e5-small embeddings, k = 5 ("plain RAG").
- **Hybrid**: vector top 5, expanded through `MERUJUK_KE` relationships (GraphRAG).

Metrics are computed over the 44 questions that have key articles (factual, rule, paraphrase, multi-article):

- **Hit@k**: at least one key article is in the top k results;
- **Recall@5**: share of key articles retrieved in the top 5 (important for multi-article questions);
- **MRR**: mean of 1/rank of the first key article.

### 7.3 Results

| Method | Hit@1 | Hit@3 | Hit@5 | Hit@10 | Recall@5 | MRR |
|---|---|---|---|---|---|---|
| Keyword (BM25) | **75.0%** | 88.6% | 90.9% | 93.2% | 88.6% | **0.820** |
| Vector (e5) | 72.7% | 88.6% | **93.2%** | **97.7%** | **92.0%** | 0.816 |
| Hybrid (vector + graph) | | | 93.2%* | | 92.0%* | 0.810 |

\* Hybrid is scored on all the articles it returns (5.6 on average: 5 from vector + 0.6 from graph expansion).

![Retrieval results](figures/08_retrieval_keseluruhan.png)

*Figure 8. Keyword vs vector on 44 questions.*

![Hit@k](figures/09_hit_at_k.png)

*Figure 9. Hit@k for k = 1 to 10. At k = 5 (used by the system), vector finds a key article for 93% of questions.*

![Per category](figures/10_retrieval_per_kategori.png)

*Figure 10. Hit@5 per category. The largest difference is in the paraphrase category.*

### 7.4 Analysis

**1. Vector wins on everyday language.** In the paraphrase category, vector hit@5 is 75% and keyword only 50%. Example: "What if I'm caught cheating in the entrance selection?" does not contain the words "kecurangan" (fraud) or "dibatalkan" (cancelled) that appear in Article 46, so keyword fails completely, while vector ranks Article 46 first. Real student questions will look more like this category than like the factual one.

**2. Keyword is very strong on factual questions, and this needs careful reading.** Factual and rule questions were written while reading the article text, so they share many exact words ("semester antara", "matrikulasi", "SKPI"). This favours keyword search. The 100% in those categories reflects test-set bias, not that keyword search is better in general.

**3. Graph expansion (hybrid) did not add new key articles on this test set.** There is no question whose key article is found only through `MERUJUK_KE`. There are two reasons:
- on the 6 multi-article questions, vector already finds all key articles by itself (recall@5 100%), because the questions mention both topics;
- the graph currently has only 28 reference relationships, and 16 of them are in Chapter II (class types and programme schemes), topics students rarely ask about. The `MENGATUR` relationship to `Konsep`, which would connect articles on the same topic across chapters, is not loaded yet.

So at this stage the added value of the graph shows in **explanation** (the source subgraph), **structural questions** (section 8), and **data integrity** (section 6), not yet in retrieval accuracy.

**4. Vector failures and their causes.**

| Question | Key article | Vector rank | Cause |
|---|---|---|---|
| What is the minimum IPK to graduate from a master's programme? | 76 | 6 | Article 76 holds the graduation requirements for 4 study levels at once, so its vector is an "average" and loses to Article 77 (honours), which also mentions IPK and master's |
| What IPK do I need to avoid being dropped out in the first year? | 69, 75 | 8 | The words "DO" and "first year" are not in the text; the articles say "preparation-stage evaluation" and "end of semester II" |
| Can I study for a bachelor's and a master's at the same time? | 14, 15 | not in top 10 | The official term is "Accelerated Learning / PSMM"; there is no word overlap and no close enough meaning |

Failure 1 shows that **one embedding per article is too coarse** for long articles. Clause-level embeddings are the most promising fix. Failures 2 and 3 are a **vocabulary gap** between students' language and the regulation's language, which can be closed with `Konsep` nodes and their synonyms (for example "DO" ↔ "putus studi", "S1 and S2 at once" ↔ "PSMM").

---

## 8. Answer evaluation

Section 7 measures whether the right article is *retrieved*. This section measures whether the *final answer* composed by the LLM is correct and faithful to the retrieved articles.

### 8.1 How it is measured

All 54 questions are answered through `answer()`, the same function the application uses (`report/scripts/eval_answers.py`). The evaluation was run with two LLMs: Groq `openai/gpt-oss-120b` (open-weight, used during development) and Claude Haiku 5.5 (`claude-haiku-5-5`, used by the production application). Retrieval and context are exactly the same; only the LLM that composes the answer differs. There are two kinds of grading:

- **Automatic.**
  - *Grounding*: every article mentioned in the answer must be in the list of retrieved articles. If not, the LLM cited something from outside the context.
  - *Cites the key article*: the answer mentions at least one key article.
  - *Refusal*: the answer to an out-of-scope question says "not found".
- **Manual.** Every answer is compared with `jawaban_acuan` (the answer key). The grade is 1 for correct, 0.5 for partly correct, and 0 for wrong or for refusing when the answer is in the regulation. Grades and reasons are stored in the `nilai` and `catatan` columns of `report/results/answers_<mode>.jsonl` (Groq) and `answers_<mode>_haiku.jsonl` (Haiku), so they can be reviewed.

The application's main mode, **hybrid**, was evaluated on all 54 questions. **cypher** mode was evaluated on the 6 structural questions, which are its job. With Groq, **vector** mode could only be evaluated on the first 23 questions because of Groq's free-tier daily limit (100 requests per day); on those 23 questions its grades were identical to hybrid. With Haiku, all three modes were evaluated in full (114 answers).

### 8.2 Results

| Metric (hybrid mode) | Groq gpt-oss-120b | Claude Haiku 5.5 |
|---|---|---|
| Correct answers, graded by hand (50 in-scope questions) | **88%** | **88%** |
| Grounded citations (answers that cite articles) | **46/46 (100%)** | **49/49 (100%)** |
| Out-of-scope questions refused | **4/4 (100%)** | **4/4 (100%)** |
| Median answer time | 9.3 s | 6.6 s |

| Correct answers per mode (Claude Haiku 5.5) | factual | rule | paraphrase | multi-article | structural | Total |
|---|---|---|---|---|---|---|
| Hybrid | 93% | 100% | 75% | 100% | 58% | **88%** |
| Vector | 93% | 100% | 75% | 100% | 42% | **86%** |
| Cypher (6 structural questions) | – | – | – | – | 100% | **6/6** |

![Answer quality](figures/12_kualitas_jawaban.png)

*Figure 12. Left: share of correct answers per category in hybrid mode (Groq). Right: cypher mode on the 6 structural questions, before and after the context fix (8.4).*

### 8.3 Analysis

**1. No invented citations.** In hybrid mode, every answer that mentions an article (46 with Groq, 49 with Haiku) mentions only articles that are in the context. In vector mode, the automatic check flagged 4 Haiku answers. On manual inspection none of them is invented: the article is mentioned inside the quoted text of another article (for example "as regulated in Article 58" inside Article 75) or is the article being asked about.

**2. When the context is not enough, the system refuses instead of guessing.** All four out-of-scope questions (tuition fee, rector's name, number of students, library hours) were answered "not found". The same happened for q034 ("dropped out") and q036 ("bachelor's and master's at once"): the articles were not retrieved (see 7.4), and the LLM refused instead of answering from its general knowledge. For a regulation system, refusing is safer than being wrong, but both cases still count as wrong because the answer does exist.

**3. Errors happen when the retrieved article is similar but not the right one.**

| Question | Grade | What happened |
|---|---|---|
| q015 class types | 0 | Article 8 (list of class types) was retrieved at rank 5, but both LLMs relied on Article 28 (language of instruction) at rank 1: Groq answered from Article 28, Haiku said not found |
| q018 IPK to graduate from a master's | 0.5 | The number 3.00 is right, but it was inferred from Article 77 (honours), not Article 76 (graduation requirements) |
| s002 articles that refer to Article 8 | 0.5 | Hybrid found only 3 of 6. This question should be answered by cypher mode |

**4. Structural questions need cypher mode.** Hybrid is correct on only 58% of structural questions, because the number of articles per chapter or a chapter's title is not written in the article text. That information is in the *structure* of the graph, and cypher mode answers all six correctly.

### 8.4 A failure found by the evaluation, and its fix

In the first round, cypher mode was correct on only 3 of 6, even though **the generated Cypher queries were always right**. For example, for "How many clauses does Article 74 have?" the query returned `[{'jumlah': 9}]`, but the LLM answered "not found".

The cause: the answering LLM received only the result rows, without knowing what the number counted. The fix is in `kg/retrieve.py`: the context for cypher mode now contains the query that was run together with its result. After the fix, all six questions are answered correctly (Figure 12, right). The first-round results are kept in `answers_cypher_v1.jsonl` for comparison.

This case shows the value of evaluating per component. The error was not in the knowledge graph or in the query, but in how the query result was passed to the LLM.

### 8.5 LLM comparison: Groq gpt-oss-120b and Claude Haiku 5.5

In hybrid mode both LLMs get **exactly the same score (88%)**, and they fail on the same questions: q015, q018 (half), q034, q036, s001, s002 (half), and s005. This means answer quality is determined by **retrieval and the knowledge graph**, not by the choice of LLM. This matches the system's design: the LLM is only a language interface, and given the same context, two different models produce equivalent answers.

Visible differences:

- **Completeness.** Haiku more often mentions related provisions that are in the context. For example in q028, Haiku gives the score 477 for regular classes and 500 for international classes, while Groq gives only 477. Both still get a manual grade of 1.
- **Caution.** Haiku more often writes "the context does not state" before giving an answer. In q015 this caution made it refuse, even though the right article was in the context.
- **Answer time.** Median 6.6 s (Haiku) versus 9.3 s (Groq).

**Hybrid beats vector on one question.** With the full vector evaluation, there is one case where graph expansion changes the outcome: s003 ("What does Article 72 clause 1 say?"). Article 72 is not in the vector top 5, so vector mode refuses, but hybrid mode reaches it through `MERUJUK_KE` from Article 73 and answers correctly. This is the only difference between the two (88% vs 86%). The question is in the structural category, so it is not part of the retrieval evaluation in section 7.

The cost of the whole Haiku evaluation (114 answers, about 120 LLM calls) is estimated at under US$0.20.

---

## 9. Limitations and future work

### 9.1 Limitations

**Knowledge coverage.** The graph holds only one document, ITS Rector Regulation No. 33 of 2025. Rector Regulations No. 18 of 2023 and No. 10 of 2024 were deliberately not loaded because they were revoked (Articles 88 and 90). However, 28 articles delegate their details to other Rector Regulations or Decrees, for example tuition fees (Article 57) and the code of ethics (Article 85). Questions about those details cannot be answered. The system is designed to answer "not found" rather than guess.

**Size and bias of the test set.** There are 44 questions for retrieval, and some categories have only 6–10 questions. One question can shift a percentage by 10–17 points. Most questions were written by the team while reading the articles, which favours keyword search (see 7.4). The test set does not yet represent real student questions.

**The graph is not yet fully used for retrieval.** On the retrieval test set, hybrid equals vector; in the answer evaluation, the difference is a single question (s003, section 8.5). The reason is that there are still few reference relationships and the `MENGATUR` relationship to `Konsep` is not loaded yet (see 7.4).

**Embedding granularity.** One vector per article is too coarse for long articles that cover several study levels at once (Article 76).

**Manual OCR corrections.** 60 articles were retyped from page images. All corrections are recorded and reviewable, but the checking was done by one person. The automatic checks in section 6 guarantee structure and consistency, not the correctness of every word.

**Dependence on the LLM.** Composing answers and writing Cypher queries use an LLM. Citation grounding can be checked automatically, but the correctness of an answer's content is still graded by hand (section 8). The Z3 rule engine covers only one rule so far, the credit limit in Article 51.

### 9.2 Future work

1. **Concepts and synonyms.** Extract `Konsep` with an LLM (`kg.extract_concepts`), review by hand, then load as `MENGATUR` relationships. Student-language synonyms ("DO", "S1 and S2 at once") are added as concept properties to close the vocabulary gap.
2. **Clause-level embeddings**, with results still grouped per article when building the context.
3. **A formal ontology** in Protégé (OWL) with a reasoner, to check the consistency of classes and relationships.
4. **More Z3 rules** for other numeric rules: study time limit (Article 72), preparation-stage evaluation (Article 69), and graduation requirements (Article 76).
5. **Derived regulations** (fees, code of ethics, academic guidelines), loaded as new `Dokumen` nodes referenced by the delegating articles.
6. **Testing with real student questions**, for example from the logs of the deployed application.

---

## 10. Reproduction

Every number in this report is produced by the following scripts (from the repo root, with Neo4j running):

```bash
python -m report.scripts.validate_parse       # parsing validation + reference audit
python -m report.scripts.validate_kg --idempotency
python -m report.scripts.eval_retrieval        # no LLM
python -m report.scripts.eval_answers          # uses the LLM in .env
python -m report.scripts.eval_answers --tag haiku   # with LLM_PROVIDER=anthropic, LLM_MODEL=claude-haiku-5-5
python -m report.scripts.figures               # all figures
```
