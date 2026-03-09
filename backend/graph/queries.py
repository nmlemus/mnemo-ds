"""All Cypher query strings for MnemoDS graph endpoints."""

RUN_GRAPH = """
MATCH (r:Run {id: $run_id})
OPTIONAL MATCH (r)-[:HAS_ROUND]->(rd:Round)
OPTIONAL MATCH (rd)-[:HAS_LLM_CALL]->(l:LLMCall)
OPTIONAL MATCH (rd)-[:HAS_EXECUTION]->(ce:CodeExecution)
OPTIONAL MATCH (rd)-[:HAS_TOOL_CALL]->(tc:ToolCall)
OPTIONAL MATCH (r)-[:HAS_PLAN]->(p:Plan)
OPTIONAL MATCH (r)-[:ENCOUNTERS_ERROR]->(e:Error)
OPTIONAL MATCH (r)-[:PRODUCES_ARTIFACT]->(a:Artifact)
OPTIONAL MATCH (r)-[:REFERENCES_CONCEPT]->(c:Concept)
OPTIONAL MATCH (r)-[:HAS_MESSAGE]->(m:Message)
RETURN
  collect(DISTINCT {
    id: r.id, label: r.run_id, type: 'Run',
    properties: {project: r.project, model: r.model, rounds: r.total_rounds, tokens: r.total_tokens, status: r.status}
  }) AS runs,
  collect(DISTINCT CASE WHEN rd IS NOT NULL THEN {
    id: rd.id, label: 'Round ' + toString(rd.round_number), type: 'Round',
    properties: {round_number: rd.round_number}
  } END) AS rounds,
  collect(DISTINCT CASE WHEN l IS NOT NULL THEN {
    id: l.id, label: l.model, type: 'LLMCall',
    properties: {model: l.model, tokens: l.tokens_used, latency_ms: l.latency_ms}
  } END) AS llm_calls,
  collect(DISTINCT CASE WHEN ce IS NOT NULL THEN {
    id: ce.id, label: 'CodeExec', type: 'CodeExecution',
    properties: {success: ce.success, code_lines: ce.code_lines, execution_time_ms: ce.execution_time_ms}
  } END) AS code_executions,
  collect(DISTINCT CASE WHEN tc IS NOT NULL THEN {
    id: tc.id, label: tc.tool_name, type: 'ToolCall',
    properties: {tool_name: tc.tool_name, success: tc.success}
  } END) AS tool_calls,
  collect(DISTINCT CASE WHEN p IS NOT NULL THEN {
    id: p.id, label: 'Plan', type: 'Plan',
    properties: {total_steps: p.total_steps, completed_steps: p.completed_steps}
  } END) AS plans,
  collect(DISTINCT CASE WHEN e IS NOT NULL THEN {
    id: e.id, label: e.error_type, type: 'Error',
    properties: {error_type: e.error_type, message: e.message, resolved: e.resolved}
  } END) AS errors,
  collect(DISTINCT CASE WHEN a IS NOT NULL THEN {
    id: a.id, label: a.filename, type: 'Artifact',
    properties: {artifact_type: a.artifact_type, filename: a.filename, size_bytes: a.size_bytes}
  } END) AS artifacts,
  collect(DISTINCT CASE WHEN c IS NOT NULL THEN {
    id: c.name, label: c.name, type: 'Concept',
    properties: {category: c.category, frequency: c.frequency}
  } END) AS concepts,
  collect(DISTINCT CASE WHEN m IS NOT NULL THEN {
    id: m.id, label: m.role, type: 'Message',
    properties: {role: m.role, turn: m.turn_number, content: left(m.content, 200)}
  } END) AS messages
"""

RUN_EDGES = """
MATCH (r:Run {id: $run_id})
OPTIONAL MATCH (r)-[r1:HAS_ROUND]->(rd:Round)
OPTIONAL MATCH (rd)-[r2:HAS_LLM_CALL]->(l:LLMCall)
OPTIONAL MATCH (rd)-[r3:HAS_EXECUTION]->(ce:CodeExecution)
OPTIONAL MATCH (rd)-[r4:HAS_TOOL_CALL]->(tc:ToolCall)
OPTIONAL MATCH (r)-[r5:HAS_PLAN]->(p:Plan)
OPTIONAL MATCH (r)-[r6:ENCOUNTERS_ERROR]->(e:Error)
OPTIONAL MATCH (r)-[r7:PRODUCES_ARTIFACT]->(a:Artifact)
OPTIONAL MATCH (r)-[r8:REFERENCES_CONCEPT]->(c:Concept)
OPTIONAL MATCH (rd)-[r9:NEXT]->(rd2:Round)
OPTIONAL MATCH (l)-[r10:GENERATES_CODE]->(ce2:CodeExecution)
OPTIONAL MATCH (l)-[r11:GENERATES_PLAN]->(p2:Plan)
OPTIONAL MATCH (ce)-[r12:RAISES]->(e2:Error)
OPTIONAL MATCH (ce)-[r13:PRODUCES]->(a2:Artifact)
RETURN
  collect(DISTINCT CASE WHEN r1 IS NOT NULL THEN {source: r.id, target: rd.id, type: 'HAS_ROUND'} END) +
  collect(DISTINCT CASE WHEN r2 IS NOT NULL THEN {source: rd.id, target: l.id, type: 'HAS_LLM_CALL'} END) +
  collect(DISTINCT CASE WHEN r3 IS NOT NULL THEN {source: rd.id, target: ce.id, type: 'HAS_EXECUTION'} END) +
  collect(DISTINCT CASE WHEN r4 IS NOT NULL THEN {source: rd.id, target: tc.id, type: 'HAS_TOOL_CALL'} END) +
  collect(DISTINCT CASE WHEN r5 IS NOT NULL THEN {source: r.id, target: p.id, type: 'HAS_PLAN'} END) +
  collect(DISTINCT CASE WHEN r6 IS NOT NULL THEN {source: r.id, target: e.id, type: 'ENCOUNTERS_ERROR'} END) +
  collect(DISTINCT CASE WHEN r7 IS NOT NULL THEN {source: r.id, target: a.id, type: 'PRODUCES_ARTIFACT'} END) +
  collect(DISTINCT CASE WHEN r8 IS NOT NULL THEN {source: r.id, target: c.name, type: 'REFERENCES_CONCEPT'} END) +
  collect(DISTINCT CASE WHEN r9 IS NOT NULL THEN {source: rd.id, target: rd2.id, type: 'NEXT'} END) +
  collect(DISTINCT CASE WHEN r10 IS NOT NULL THEN {source: l.id, target: ce2.id, type: 'GENERATES_CODE'} END) +
  collect(DISTINCT CASE WHEN r11 IS NOT NULL THEN {source: l.id, target: p2.id, type: 'GENERATES_PLAN'} END) +
  collect(DISTINCT CASE WHEN r12 IS NOT NULL THEN {source: ce.id, target: e2.id, type: 'RAISES'} END) +
  collect(DISTINCT CASE WHEN r13 IS NOT NULL THEN {source: ce.id, target: a2.id, type: 'PRODUCES'} END)
  AS edges
"""

PROJECT_GRAPH = """
MATCH (p:Project {name: $project_name})-[:HAS_RUN]->(r:Run)
OPTIONAL MATCH (r)-[:REFERENCES_CONCEPT]->(c:Concept)
OPTIONAL MATCH (r)-[:ENCOUNTERS_ERROR]->(e:Error)
RETURN
  {id: p.name, label: p.name, type: 'Project',
   properties: {run_count: p.run_count, health_score: p.health_score}} AS project,
  collect(DISTINCT {
    id: r.id, label: r.run_id, type: 'Run',
    properties: {rounds: r.total_rounds, tokens: r.total_tokens, status: r.status, model: r.model}
  }) AS runs,
  collect(DISTINCT CASE WHEN c IS NOT NULL THEN {
    id: c.name, label: c.name, type: 'Concept',
    properties: {category: c.category, frequency: c.frequency}
  } END) AS concepts,
  collect(DISTINCT CASE WHEN e IS NOT NULL THEN {
    id: e.id, label: e.error_type, type: 'Error',
    properties: {message: e.message}
  } END) AS errors
"""

CONCEPT_SUBGRAPH = """
MATCH (c:Concept {name: $concept_name})
OPTIONAL MATCH (r:Run)-[:REFERENCES_CONCEPT]->(c)
OPTIONAL MATCH (c)-[:RELATED_TO]-(c2:Concept)
RETURN c, collect(DISTINCT r) AS runs, collect(DISTINCT c2) AS related_concepts
"""

RUN_TIMELINE = """
MATCH (r:Run {id: $run_id})-[:HAS_ROUND]->(rd:Round)
OPTIONAL MATCH (rd)-[:HAS_LLM_CALL]->(l:LLMCall)
OPTIONAL MATCH (rd)-[:HAS_EXECUTION]->(ce:CodeExecution)
OPTIONAL MATCH (rd)-[:HAS_TOOL_CALL]->(tc:ToolCall)
OPTIONAL MATCH (ce)-[:RAISES]->(e:Error)
OPTIONAL MATCH (ce)-[:PRODUCES]->(a:Artifact)
WITH rd, l, ce, tc, e, a
ORDER BY rd.round_number ASC
RETURN
  rd.round_number AS round_number,
  rd.id AS round_id,
  collect(DISTINCT CASE WHEN l IS NOT NULL THEN {
    id: l.id, model: l.model, tokens: l.tokens_used, latency_ms: l.latency_ms,
    has_code: l.has_code, has_plan: l.has_plan, has_answer: l.has_answer
  } END) AS llm_calls,
  collect(DISTINCT CASE WHEN ce IS NOT NULL THEN {
    id: ce.id, success: ce.success, code: left(ce.code, 500), output: left(ce.output, 300),
    error: ce.error, images_count: ce.images_count, execution_time_ms: ce.execution_time_ms,
    code_lines: ce.code_lines
  } END) AS code_executions,
  collect(DISTINCT CASE WHEN tc IS NOT NULL THEN {
    id: tc.id, tool_name: tc.tool_name, success: tc.success, execution_time_ms: tc.execution_time_ms
  } END) AS tool_calls,
  collect(DISTINCT CASE WHEN e IS NOT NULL THEN {
    id: e.id, error_type: e.error_type, message: e.message
  } END) AS errors,
  collect(DISTINCT CASE WHEN a IS NOT NULL THEN {
    id: a.id, artifact_type: a.artifact_type, filename: a.filename
  } END) AS artifacts
"""
