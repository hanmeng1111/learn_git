"""Data export service for converting query results to CSV/JSON."""

import csv
import io
import json
from datetime import datetime
from typing import Any
from fastapi.responses import StreamingResponse
from app.models.schemas import QueryResult


class ExportService:
    """Service for exporting query results to various formats."""

    def export_to_csv_response(
        self, result: QueryResult, database_name: str
    ) -> StreamingResponse:
        """Export query result as CSV file download response.

        Args:
            result: Query result with columns and rows
            database_name: Database name for filename

        Returns:
            StreamingResponse with CSV content
        """
        output = io.StringIO()
        writer = csv.writer(output)

        # Write header row
        headers = [col.name for col in result.columns]
        writer.writerow(headers)

        # Write data rows
        for row in result.rows:
            writer.writerow([row.get(h, "") for h in headers])

        csv_content = output.getvalue()
        output.close()

        timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        filename = f"{database_name}_{timestamp}.csv"

        return StreamingResponse(
            iter([csv_content]),
            media_type="text/csv",
            headers={
                "Content-Disposition": f'attachment; filename="{filename}"',
                "X-Export-Format": "csv",
                "X-Export-Rows": str(result.row_count),
                "Access-Control-Expose-Headers": "Content-Disposition, X-Export-Format, X-Export-Rows",
            },
        )

    def export_to_json_response(
        self, result: QueryResult, database_name: str
    ) -> StreamingResponse:
        """Export query result as JSON file download response.

        Args:
            result: Query result with columns and rows
            database_name: Database name for filename

        Returns:
            StreamingResponse with JSON content
        """
        export_data = {
            "database": database_name,
            "exportedAt": datetime.now().isoformat(),
            "sql": result.sql,
            "rowCount": result.row_count,
            "executionTimeMs": result.execution_time_ms,
            "columns": [
                {"name": col.name, "dataType": col.data_type}
                for col in result.columns
            ],
            "rows": result.rows,
        }

        json_content = json.dumps(export_data, ensure_ascii=False, indent=2, default=str)

        timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        filename = f"{database_name}_{timestamp}.json"

        return StreamingResponse(
            iter([json_content]),
            media_type="application/json",
            headers={
                "Content-Disposition": f'attachment; filename="{filename}"',
                "X-Export-Format": "json",
                "X-Export-Rows": str(result.row_count),
                "Access-Control-Expose-Headers": "Content-Disposition, X-Export-Format, X-Export-Rows",
            },
        )

    def format_result_preview(self, result: QueryResult, fmt: str) -> str:
        """Format query result as a string preview (for API responses).

        Args:
            result: Query result
            fmt: Format type ('csv' or 'json')

        Returns:
            Formatted string
        """
        if fmt == "csv":
            output = io.StringIO()
            writer = csv.writer(output)
            headers = [col.name for col in result.columns]
            writer.writerow(headers)
            for row in result.rows:
                writer.writerow([row.get(h, "") for h in headers])
            return output.getvalue()
        elif fmt == "json":
            return json.dumps(result.rows, ensure_ascii=False, indent=2, default=str)
        else:
            raise ValueError(f"Unsupported export format: {fmt}")


export_service = ExportService()
