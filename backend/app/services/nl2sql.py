"""Natural Language to SQL conversion service using OpenAI."""

from openai import AsyncOpenAI
from app.config import settings
from app.models.database import DatabaseType
import logging

logger = logging.getLogger(__name__)


class NaturalLanguageToSQLService:
    """Service for converting natural language queries to SQL using OpenAI."""

    def __init__(self):
        """Initialize OpenAI client."""
        self.client = AsyncOpenAI(
            api_key=settings.openai_api_key,
            base_url=settings.openai_api_base,
            timeout=300.0,
        )
        self.model = settings.openai_model

    def _build_prompt(
        self, user_prompt: str, metadata: dict, db_type: DatabaseType = DatabaseType.POSTGRESQL
    ) -> list[dict[str, str]]:
        """Build the prompt for OpenAI with database metadata context.

        Args:
            user_prompt: Natural language query from user
            metadata: Database schema metadata dictionary
            db_type: Database type (PostgreSQL or MySQL)

        Returns:
            List of messages for OpenAI chat completion
        """
        all_tables = metadata.get("tables", [])
        all_views = metadata.get("views", [])

        # Try to filter tables relevant to the user's prompt
        prompt_lower = user_prompt.lower()
        keywords = [w for w in prompt_lower.replace("_", " ").split() if len(w) > 1]

        matched_tables = []
        for table in all_tables:
            table_name = table.get("name", "").lower()
            schema_name = table.get("schemaName", "").lower()
            # Match if any keyword appears in table or schema name
            if any(kw in table_name or kw in schema_name for kw in keywords):
                matched_tables.append(table)

        # If too few matches, fall back to all tables but limit count
        if len(matched_tables) < 3:
            matched_tables = all_tables

        # Limit to 60 tables max to keep prompt size reasonable
        MAX_TABLES = 60
        truncated = False
        if len(matched_tables) > MAX_TABLES:
            matched_tables = matched_tables[:MAX_TABLES]
            truncated = True

        # Build schema context
        schema_context = []
        for table in matched_tables:
            columns_info = []
            for col in table.get("columns", []):
                col_desc = f"  - {col['name']} ({col['dataType']})"
                if col.get("primaryKey"):
                    col_desc += " PRIMARY KEY"
                if not col.get("nullable", True):
                    col_desc += " NOT NULL"
                if col.get("unique"):
                    col_desc += " UNIQUE"
                columns_info.append(col_desc)

            row_count = table.get("rowCount", "unknown")
            table_info = f"Table: {table['schemaName']}.{table['name']} ({row_count} rows)\n"
            table_info += "\n".join(columns_info)
            schema_context.append(table_info)

        for view in all_views[:10]:
            columns_info = [f"  - {col['name']} ({col['dataType']})" for col in view.get("columns", [])]
            view_info = f"View: {view['schemaName']}.{view['name']}\n"
            view_info += "\n".join(columns_info)
            schema_context.append(view_info)

        schema_text = "\n\n".join(schema_context)

        if truncated:
            schema_text += f"\n\n(Showing first {MAX_TABLES} of {len(all_tables)} tables. If you need other tables, mention them by name.)"

        # Build database-specific rules
        if db_type == DatabaseType.MYSQL:
            db_name = "MySQL"
            syntax_rules = """3. Use backticks for identifiers (e.g., `table_name`, `column_name`)
4. Return valid MySQL syntax
5. Use MySQL LIMIT syntax (LIMIT n)
6. Be aware of MySQL-specific features like AUTO_INCREMENT
7. IMPORTANT: Do NOT prefix table names with schema/database name. Use just the table name (e.g., `xxl_job_user`, NOT `xxl_job.xxl_job_user`)"""
        else:
            db_name = "PostgreSQL"
            syntax_rules = """3. Use proper schema qualification (schema.table)
4. Return valid PostgreSQL syntax
5. Use double quotes for identifiers if needed"""

        system_message = f"""You are an expert SQL query generator for {db_name} databases.

Database Schema:
{schema_text}

Rules:
1. Generate ONLY SELECT queries (no INSERT/UPDATE/DELETE/DROP)
2. Always include LIMIT clause (max 1000 rows)
{syntax_rules}
8. Handle both English and Chinese natural language
9. Be concise - return just the SQL query

Output format:
Return ONLY the SQL query, nothing else. No explanations, no markdown, just the SQL."""

        return [
            {"role": "system", "content": system_message},
            {"role": "user", "content": user_prompt},
        ]

    async def generate_sql(
        self, user_prompt: str, metadata: dict, db_type: DatabaseType = DatabaseType.POSTGRESQL
    ) -> dict[str, str]:
        """Convert natural language to SQL query.

        Args:
            user_prompt: Natural language query
            metadata: Database schema metadata dictionary
            db_type: Database type (PostgreSQL or MySQL)

        Returns:
            Dict with 'sql' and 'explanation' keys

        Raises:
            Exception: If OpenAI API call fails
        """
        try:
            messages = self._build_prompt(user_prompt, metadata, db_type)

            logger.info(f"Calling LLM API: model={self.model}, base_url={settings.openai_api_base}, messages_count={len(messages)}")

            # Call OpenAI API
            response = await self.client.chat.completions.create(
                model=self.model,
                messages=messages,
                temperature=0.1,  # Low temperature for consistent SQL generation
                max_tokens=2048,
            )

            generated_sql = response.choices[0].message.content.strip()

            # Clean up the response (remove markdown code blocks if present)
            if generated_sql.startswith("```sql"):
                generated_sql = generated_sql.replace("```sql", "").replace("```", "").strip()
            elif generated_sql.startswith("```"):
                generated_sql = generated_sql.replace("```", "").strip()

            # Generate explanation
            explanation = f"Generated SQL from: {user_prompt}"

            logger.info(f"Generated SQL for prompt: {user_prompt[:50]}...")

            return {"sql": generated_sql, "explanation": explanation}

        except Exception as e:
            logger.error(f"Failed to generate SQL: {type(e).__name__}: {str(e)}")
            import traceback
            logger.error(traceback.format_exc())
            raise Exception(f"Failed to generate SQL: {str(e)}")


# Global instance
nl2sql_service = NaturalLanguageToSQLService()
