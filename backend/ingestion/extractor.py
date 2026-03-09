"""
DS-specific concept extraction from code and LLM responses.
Uses Claude for rich extraction, falls back to regex patterns.
"""
import json
import re
from collections import Counter
from anthropic import AsyncAnthropic
from config import get_settings

EXTRACTION_PROMPT = """You are analyzing a Data Science agent run. The agent executes Python code, trains models, and produces charts/reports.

From the following run data (messages and code), extract:
1. CONCEPTS: Libraries, algorithms, metrics, data operations, and techniques used
   (e.g., "pandas", "RandomForest", "accuracy", "groupby", "feature engineering")
2. RELATIONSHIPS: How concepts relate
   (e.g., "sklearn PROVIDES RandomForest", "RandomForest EVALUATES accuracy")

Respond ONLY with valid JSON:
{{
  "concepts": [
    {{"name": "string", "category": "library|algorithm|metric|data_operation|technique|other",
     "context": "brief explanation"}}
  ],
  "relationships": [
    {{"from": "concept_name", "relation": "USES|PROVIDES|EVALUATES|TRANSFORMS|PRODUCES|RELATED_TO",
     "to": "concept_name"}}
  ]
}}

If there are no clear concepts, return empty arrays.

Run data:
{content}"""

# DS-specific regex patterns
_LIB_RE = re.compile(
    r'\b(pandas|numpy|sklearn|scikit.learn|matplotlib|seaborn|scipy|statsmodels|'
    r'xgboost|lightgbm|catboost|tensorflow|keras|torch|pytorch|plotly|altair|'
    r'polars|dask|vaex|missingno|ydata.profiling|sweetviz|shap|lime|'
    r'imblearn|optuna|hyperopt|mlflow|wandb|joblib|pickle)\b',
    re.IGNORECASE,
)

_ALGO_RE = re.compile(
    r'\b(RandomForest|GradientBoosting|XGBoost|LightGBM|CatBoost|'
    r'LinearRegression|LogisticRegression|Ridge|Lasso|ElasticNet|'
    r'SVM|SVC|SVR|KMeans|DBSCAN|AgglomerativeClustering|'
    r'PCA|TSNE|UMAP|LDA|IsolationForest|'
    r'DecisionTree|NaiveBayes|KNN|AdaBoost|'
    r'NeuralNetwork|LSTM|CNN|Transformer|'
    r'BayesianOptimization|GridSearch|RandomizedSearch)\b',
    re.IGNORECASE,
)

_METRIC_RE = re.compile(
    r'\b(accuracy|precision|recall|f1.score|f1_score|'
    r'rmse|mae|mse|r2|r2_score|roc.auc|auc|'
    r'confusion.matrix|cross.validation|log.loss|'
    r'silhouette.score|explained.variance|mean.absolute)\b',
    re.IGNORECASE,
)

_DATA_RE = re.compile(
    r'\b(merge|join|groupby|pivot|melt|fillna|dropna|'
    r'normalize|standardize|encode|label.encode|one.hot|'
    r'train.test.split|resample|interpolate|'
    r'feature.engineering|feature.selection|feature.importance|'
    r'correlation|describe|info|shape|dtypes|'
    r'read_csv|read_excel|read_parquet|to_csv|to_parquet)\b',
    re.IGNORECASE,
)

_FILE_RE = re.compile(r'\b[\w/.-]+\.(csv|xlsx|parquet|json|pkl|h5|png|jpg|pdf|ipynb)\b')


async def extract_entities(messages: list[dict], code_blocks: list[str] | None = None) -> dict:
    """Extract DS concepts from messages and code. Uses LLM when available."""
    settings = get_settings()
    if not settings.anthropic_api_key:
        return extract_entities_keywords(messages, code_blocks)

    client = AsyncAnthropic(api_key=settings.anthropic_api_key)

    parts = [f"[{m['role'].upper()}]: {m['content'][:500]}" for m in messages[:20]]
    if code_blocks:
        parts.extend([f"[CODE]: {c[:500]}" for c in code_blocks[:10]])
    content = "\n".join(parts)

    try:
        response = await client.messages.create(
            model="claude-sonnet-4-6",
            max_tokens=2000,
            messages=[
                {"role": "user", "content": EXTRACTION_PROMPT.format(content=content)}
            ],
        )
        return json.loads(response.content[0].text)
    except (json.JSONDecodeError, IndexError, Exception):
        return extract_entities_keywords(messages, code_blocks)


def extract_entities_keywords(
    messages: list[dict], code_blocks: list[str] | None = None
) -> dict:
    """Extract DS concepts using regex patterns. No LLM required."""
    all_text = "\n".join(m.get("content", "") for m in messages)
    if code_blocks:
        all_text += "\n" + "\n".join(code_blocks)

    concepts = []
    seen_names: set[str] = set()

    # Libraries
    for match in _LIB_RE.finditer(all_text):
        name = match.group(1).lower()
        if name not in seen_names:
            seen_names.add(name)
            concepts.append({"name": name, "category": "library", "context": "Library used"})

    # Algorithms
    for match in _ALGO_RE.finditer(all_text):
        name = match.group(1)
        name_lower = name.lower()
        if name_lower not in seen_names:
            seen_names.add(name_lower)
            concepts.append({"name": name, "category": "algorithm", "context": "Algorithm used"})

    # Metrics
    for match in _METRIC_RE.finditer(all_text):
        name = match.group(1).lower().replace(".", "_")
        if name not in seen_names:
            seen_names.add(name)
            concepts.append({"name": name, "category": "metric", "context": "Metric computed"})

    # Data operations
    for match in _DATA_RE.finditer(all_text):
        name = match.group(1).lower().replace(".", "_")
        if name not in seen_names:
            seen_names.add(name)
            concepts.append({"name": name, "category": "data_operation", "context": "Data operation"})

    # File references
    file_refs = _FILE_RE.findall(all_text)
    ext_counts = Counter(file_refs)
    for ext, count in ext_counts.most_common(5):
        name = f".{ext} files"
        if name not in seen_names:
            seen_names.add(name)
            concepts.append({"name": name, "category": "other", "context": f"{count} {ext} files referenced"})

    # Build relationships
    relationships = []
    libs = [c for c in concepts if c["category"] == "library"]
    algos = [c for c in concepts if c["category"] == "algorithm"]
    metrics = [c for c in concepts if c["category"] == "metric"]

    for algo in algos[:5]:
        for lib in libs[:3]:
            if lib["name"] in ("sklearn", "scikit-learn", "xgboost", "lightgbm", "catboost"):
                relationships.append({
                    "from": lib["name"], "relation": "PROVIDES", "to": algo["name"]
                })
    for metric in metrics[:5]:
        for algo in algos[:3]:
            relationships.append({
                "from": algo["name"], "relation": "EVALUATES", "to": metric["name"]
            })

    return {
        "concepts": concepts[:30],
        "relationships": relationships[:15],
    }
