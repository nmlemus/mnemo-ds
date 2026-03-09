"""
Write parsed DSAgent run data to Neo4j using MERGE for idempotency.
"""
import sys
from pathlib import Path

APP_ROOT = Path(__file__).resolve().parent.parent
if str(APP_ROOT) not in sys.path:
    sys.path.insert(0, str(APP_ROOT))

from db.neo4j import run_write
from ingestion.parser import ParsedRun


async def write_run_to_graph(run: ParsedRun, user_id: str, project_name: str):
    """Write a full parsed DSAgent run into Neo4j."""
    # 1. Create/merge Project node
    await run_write(
        """
        MERGE (p:Project {name: $name, user_id: $user_id})
        ON CREATE SET p.id = $project_id, p.run_count = 1, p.health_score = 0.0
        ON MATCH SET p.run_count = p.run_count + 1
        """,
        {
            "name": project_name,
            "user_id": user_id,
            "project_id": f"p_{project_name.lower().replace(' ', '_')}",
        },
    )

    # 2. Create Run node
    await run_write(
        """
        MERGE (r:Run {id: $id})
        SET r.run_id = $run_id,
            r.project = $project,
            r.user_id = $user_id,
            r.status = $status,
            r.model = $model,
            r.intent = $intent,
            r.started_at = CASE WHEN $started_at IS NOT NULL THEN datetime($started_at) ELSE null END,
            r.ended_at = CASE WHEN $ended_at IS NOT NULL THEN datetime($ended_at) ELSE null END,
            r.total_rounds = $total_rounds,
            r.total_tokens = $total_tokens,
            r.user_message = $user_message,
            r.health_score = 0.0
        """,
        {
            "id": run.id,
            "run_id": run.run_id,
            "project": project_name,
            "user_id": user_id,
            "status": run.status,
            "model": run.model,
            "intent": run.intent,
            "started_at": run.started_at.isoformat() if run.started_at else None,
            "ended_at": run.ended_at.isoformat() if run.ended_at else None,
            "total_rounds": run.total_rounds,
            "total_tokens": run.total_tokens,
            "user_message": run.user_message[:500],
        },
    )

    # 3. Link Project -> Run
    await run_write(
        """
        MATCH (p:Project {name: $project_name, user_id: $user_id})
        MATCH (r:Run {id: $run_id})
        MERGE (p)-[:HAS_RUN]->(r)
        """,
        {"project_name": project_name, "user_id": user_id, "run_id": run.id},
    )

    # 4. Create Round nodes with NEXT chain
    prev_round_id = None
    for rnd in run.rounds:
        round_id = f"round_{run.run_id[:8]}_{rnd.number}"
        await run_write(
            """
            MERGE (rd:Round {id: $id})
            SET rd.run_id = $run_id,
                rd.round_number = $round_number
            WITH rd
            MATCH (r:Run {id: $run_node_id})
            MERGE (r)-[:HAS_ROUND]->(rd)
            """,
            {
                "id": round_id,
                "run_id": run.run_id,
                "round_number": rnd.number,
                "run_node_id": run.id,
            },
        )
        if prev_round_id:
            await run_write(
                """
                MATCH (r1:Round {id: $prev_id})
                MATCH (r2:Round {id: $curr_id})
                MERGE (r1)-[:NEXT]->(r2)
                """,
                {"prev_id": prev_round_id, "curr_id": round_id},
            )
        prev_round_id = round_id

    # 5. Create LLMCall nodes
    for llm in run.llm_calls:
        round_id = f"round_{run.run_id[:8]}_{llm.round_number}"
        await run_write(
            """
            MERGE (l:LLMCall {id: $id})
            SET l.run_id = $run_id,
                l.round_number = $round_number,
                l.model = $model,
                l.tokens_used = $tokens_used,
                l.latency_ms = $latency_ms,
                l.temperature = $temperature,
                l.has_code = $has_code,
                l.has_plan = $has_plan,
                l.has_answer = $has_answer
            WITH l
            OPTIONAL MATCH (rd:Round {id: $round_id})
            FOREACH (_ IN CASE WHEN rd IS NOT NULL THEN [1] ELSE [] END |
                MERGE (rd)-[:HAS_LLM_CALL]->(l)
            )
            """,
            {
                "id": llm.id,
                "run_id": run.run_id,
                "round_number": llm.round_number,
                "model": llm.model,
                "tokens_used": llm.tokens_used,
                "latency_ms": llm.latency_ms,
                "temperature": llm.temperature,
                "has_code": llm.has_code,
                "has_plan": llm.has_plan,
                "has_answer": llm.has_answer,
                "round_id": round_id,
            },
        )

    # 6. Create CodeExecution nodes
    for ce in run.code_executions:
        round_id = f"round_{run.run_id[:8]}_{ce.round_number}"
        await run_write(
            """
            MERGE (e:CodeExecution {id: $id})
            SET e.run_id = $run_id,
                e.round_number = $round_number,
                e.code = $code,
                e.success = $success,
                e.output = $output,
                e.error = $error,
                e.images_count = $images_count,
                e.execution_time_ms = $execution_time_ms,
                e.code_lines = $code_lines
            WITH e
            OPTIONAL MATCH (rd:Round {id: $round_id})
            FOREACH (_ IN CASE WHEN rd IS NOT NULL THEN [1] ELSE [] END |
                MERGE (rd)-[:HAS_EXECUTION]->(e)
            )
            """,
            {
                "id": ce.id,
                "run_id": run.run_id,
                "round_number": ce.round_number,
                "code": ce.code,
                "success": ce.success,
                "output": ce.output,
                "error": ce.error,
                "images_count": ce.images_count,
                "execution_time_ms": ce.execution_time_ms,
                "code_lines": ce.code_lines,
                "round_id": round_id,
            },
        )

    # 7. Create ToolCall nodes
    for tc in run.tool_calls:
        round_id = f"round_{run.run_id[:8]}_{tc.round_number}"
        await run_write(
            """
            MERGE (t:ToolCall {id: $id})
            SET t.run_id = $run_id,
                t.tool_name = $tool_name,
                t.arguments_summary = $arguments_summary,
                t.success = $success,
                t.error = $error,
                t.execution_time_ms = $execution_time_ms
            WITH t
            OPTIONAL MATCH (rd:Round {id: $round_id})
            FOREACH (_ IN CASE WHEN rd IS NOT NULL THEN [1] ELSE [] END |
                MERGE (rd)-[:HAS_TOOL_CALL]->(t)
            )
            """,
            {
                "id": tc.id,
                "run_id": run.run_id,
                "tool_name": tc.tool_name,
                "arguments_summary": tc.arguments_summary,
                "success": tc.success,
                "error": tc.error,
                "execution_time_ms": tc.execution_time_ms,
                "round_id": round_id,
            },
        )

    # 8. Create Plan nodes
    for plan in run.plans:
        await run_write(
            """
            MERGE (p:Plan {id: $id})
            SET p.run_id = $run_id,
                p.raw_text = $raw_text,
                p.total_steps = $total_steps,
                p.completed_steps = $completed_steps
            WITH p
            MATCH (r:Run {id: $run_node_id})
            MERGE (r)-[:HAS_PLAN]->(p)
            """,
            {
                "id": plan.id,
                "run_id": run.run_id,
                "raw_text": plan.raw_text,
                "total_steps": plan.total_steps,
                "completed_steps": plan.completed_steps,
                "run_node_id": run.id,
            },
        )

    # 9. Create Artifact nodes
    for art in run.artifacts:
        await run_write(
            """
            MERGE (a:Artifact {id: $id})
            SET a.run_id = $run_id,
                a.artifact_type = $artifact_type,
                a.path = $path,
                a.filename = $filename,
                a.size_bytes = $size_bytes
            WITH a
            MATCH (r:Run {id: $run_node_id})
            MERGE (r)-[:PRODUCES_ARTIFACT]->(a)
            """,
            {
                "id": art.id,
                "run_id": run.run_id,
                "artifact_type": art.artifact_type,
                "path": art.path,
                "filename": art.filename,
                "size_bytes": art.size_bytes,
                "run_node_id": run.id,
            },
        )

    # 10. Create Error nodes
    for err in run.errors:
        await run_write(
            """
            MERGE (e:Error {id: $id})
            SET e.run_id = $run_id,
                e.error_type = $error_type,
                e.message = $message,
                e.traceback = $traceback,
                e.resolved = false,
                e.round_number = $round_number
            WITH e
            MATCH (r:Run {id: $run_node_id})
            MERGE (r)-[:ENCOUNTERS_ERROR]->(e)
            """,
            {
                "id": err.id,
                "run_id": run.run_id,
                "error_type": err.error_type,
                "message": err.message,
                "traceback": err.traceback,
                "round_number": err.round_number,
                "run_node_id": run.id,
            },
        )

    # 11. Create Message nodes (user + assistant)
    prev_msg_id = None
    for i, msg in enumerate(run.messages):
        msg_id = f"m_{run.run_id[:8]}_{i}"
        await run_write(
            """
            MERGE (m:Message {id: $id})
            SET m.run_id = $run_id,
                m.role = $role,
                m.content = $content,
                m.turn_number = $turn_number,
                m.timestamp = CASE WHEN $timestamp IS NOT NULL THEN datetime($timestamp) ELSE null END
            WITH m
            MATCH (r:Run {id: $run_node_id})
            MERGE (r)-[:HAS_MESSAGE]->(m)
            """,
            {
                "id": msg_id,
                "run_id": run.run_id,
                "role": msg["role"],
                "content": msg["content"][:2000],
                "turn_number": i,
                "timestamp": msg.get("timestamp"),
                "run_node_id": run.id,
            },
        )
        if prev_msg_id:
            await run_write(
                """
                MATCH (m1:Message {id: $prev_id})
                MATCH (m2:Message {id: $curr_id})
                MERGE (m1)-[:NEXT]->(m2)
                """,
                {"prev_id": prev_msg_id, "curr_id": msg_id},
            )
        prev_msg_id = msg_id

    # 12. Link LLMCalls to CodeExecutions they generate
    for rnd in run.rounds:
        for llm in rnd.llm_calls:
            if llm.has_code:
                for ce in rnd.code_executions:
                    await run_write(
                        """
                        MATCH (l:LLMCall {id: $llm_id})
                        MATCH (e:CodeExecution {id: $ce_id})
                        MERGE (l)-[:GENERATES_CODE]->(e)
                        """,
                        {"llm_id": llm.id, "ce_id": ce.id},
                    )
            if llm.has_plan and run.plans:
                await run_write(
                    """
                    MATCH (l:LLMCall {id: $llm_id})
                    MATCH (p:Plan {id: $plan_id})
                    MERGE (l)-[:GENERATES_PLAN]->(p)
                    """,
                    {"llm_id": llm.id, "plan_id": run.plans[-1].id},
                )

    # 13. Link CodeExecution -> Error
    for ce in run.code_executions:
        if not ce.success:
            err_id = f"e_{ce.id}"
            await run_write(
                """
                MATCH (ce:CodeExecution {id: $ce_id})
                MATCH (e:Error {id: $err_id})
                MERGE (ce)-[:RAISES]->(e)
                """,
                {"ce_id": ce.id, "err_id": err_id},
            )

    # 14. Link CodeExecution -> Artifact (same round)
    for rnd in run.rounds:
        for ce in rnd.code_executions:
            for art in run.artifacts:
                await run_write(
                    """
                    MATCH (ce:CodeExecution {id: $ce_id})
                    MATCH (a:Artifact {id: $art_id})
                    MERGE (ce)-[:PRODUCES]->(a)
                    """,
                    {"ce_id": ce.id, "art_id": art.id},
                )


async def write_concepts_to_graph(
    concepts: list[dict],
    relationships: list[dict],
    run_id: str,
    message_ids: list[str],
):
    """Write extracted concepts and relationships to the graph."""
    for concept in concepts:
        await run_write(
            """
            MERGE (c:Concept {name: $name})
            ON CREATE SET c.id = $id, c.category = $category, c.frequency = 1
            ON MATCH SET c.frequency = c.frequency + 1
            WITH c
            MATCH (r:Run {id: $run_id})
            MERGE (r)-[:REFERENCES_CONCEPT]->(c)
            """,
            {
                "name": concept["name"],
                "id": f"c_{concept['name'].lower().replace(' ', '_')[:20]}",
                "category": concept.get("category", "other"),
                "run_id": run_id,
            },
        )

        for mid in message_ids[:5]:
            await run_write(
                """
                MATCH (m:Message {id: $mid})
                MATCH (c:Concept {name: $name})
                MERGE (m)-[:REFERENCES_CONCEPT]->(c)
                """,
                {"mid": mid, "name": concept["name"]},
            )

    for rel in relationships:
        await run_write(
            """
            MATCH (c1:Concept {name: $from_name})
            MATCH (c2:Concept {name: $to_name})
            MERGE (c1)-[:RELATED_TO {relation: $relation}]->(c2)
            """,
            {
                "from_name": rel["from"],
                "to_name": rel["to"],
                "relation": rel.get("relation", "RELATED_TO"),
            },
        )
