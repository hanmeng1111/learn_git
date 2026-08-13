"""Data export API endpoints."""

import json
from fastapi import APIRouter, Depends, HTTPException, status, Query as QueryParam
from sqlmodel import Session, select
from typing import Literal
from app.database import get_session
from app.models.database import DatabaseConnection
from app.models.query import QuerySource
from app.models.schemas import (
    QueryInput,
    QueryResult,
    NaturalLanguageInput,
    GeneratedSqlResponse,
)
from app.services.query_wrapper import execute_query_with_service
from app.services.sql_validator import SqlValidationError
from app.services.export_service import export_service
from app.services.nl2sql import nl2sql_service
from app.services.metadata import get_cached_metadata

router = APIRouter(prefix="/api/v1/dbs", tags=["export"])


@router.post("/{name}/query/export")
async def export_query_result(
    name: str,
    input_data: QueryInput,
    format: Literal["csv", "json"] = QueryParam(
        default="csv", description="Export format: csv or json"
    ),
    session: Session = Depends(get_session),
):
    """Execute a SQL query and export the result as a downloadable file.

    This endpoint combines query execution and data export into a single step.
    The response is a file download (CSV or JSON).

    Args:
        name: Database connection name
        input_data: Query input with SQL
        format: Export format - 'csv' or 'json'
        session: Database session

    Returns:
        File download (StreamingResponse) with query results
    """
    # Get connection
    statement = select(DatabaseConnection).where(
        DatabaseConnection.name == name
    )
    connection = session.exec(statement).first()

    if not connection:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Database connection '{name}' not found",
        )

    # Execute query
    try:
        result = await execute_query_with_service(
            session,
            name,
            connection.db_type,
            connection.url,
            input_data.sql,
            QuerySource.MANUAL,
        )
    except SqlValidationError as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(e),
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Query execution failed: {str(e)}",
        )

    # Export result
    if result.row_count == 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Query returned 0 rows, nothing to export",
        )

    if format == "csv":
        return export_service.export_to_csv_response(result, name)
    elif format == "json":
        return export_service.export_to_json_response(result, name)
    else:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported export format: {format}",
        )


@router.post("/{name}/query/natural-export")
async def natural_language_query_and_export(
    name: str,
    input_data: NaturalLanguageInput,
    format: Literal["csv", "json"] = QueryParam(
        default="csv", description="Export format: csv or json"
    ),
    session: Session = Depends(get_session),
):
    """One-click automation: Natural Language -> SQL -> Execute -> Export.

    This endpoint demonstrates the automated pipeline:
    1. Convert natural language prompt to SQL using AI (GLM-4.7)
    2. Execute the generated SQL against the database
    3. Export the query results as a downloadable file

    Args:
        name: Database connection name
        input_data: Natural language prompt
        format: Export format - 'csv' or 'json'
        session: Database session

    Returns:
        File download (StreamingResponse) with query results
    """
    # Get connection
    statement = select(DatabaseConnection).where(DatabaseConnection.name == name)
    connection = session.exec(statement).first()

    if not connection:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Database connection '{name}' not found",
        )

    # Step 1: Get metadata for NL2SQL context
    try:
        metadata_obj = await get_cached_metadata(session, connection.name)
        if not metadata_obj:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Metadata not found for database '{name}'. Please refresh metadata first.",
            )
        metadata = json.loads(metadata_obj.metadata_json)
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to load metadata: {str(e)}",
        )

    # Step 2: Generate SQL from natural language
    try:
        nl_result = await nl2sql_service.generate_sql(
            input_data.prompt, metadata, connection.db_type
        )
        generated_sql = nl_result["sql"]
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to generate SQL from natural language: {str(e)}",
        )

    # Step 3: Execute the generated SQL
    try:
        result = await execute_query_with_service(
            session,
            name,
            connection.db_type,
            connection.url,
            generated_sql,
            QuerySource.NATURAL_LANGUAGE,
        )
    except SqlValidationError as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Generated SQL validation failed: {str(e)}",
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Query execution failed: {str(e)}",
        )

    # Step 4: Export result
    if result.row_count == 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Query returned 0 rows, nothing to export",
        )

    if format == "csv":
        response = export_service.export_to_csv_response(result, name)
    elif format == "json":
        response = export_service.export_to_json_response(result, name)
    else:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported export format: {format}",
        )

    # Add generated SQL info to response headers for transparency
    response.headers["X-Generated-SQL"] = generated_sql[:500]
    response.headers["Access-Control-Expose-Headers"] += ", X-Generated-SQL"
    return response
