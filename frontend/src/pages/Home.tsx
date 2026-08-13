/** Main page with integrated database management and query interface. */

import React, { useState, useEffect } from "react";
import {
  Spin,
  Button,
  Input,
  Space,
  Table,
  message,
  Typography,
  Empty,
  Tabs,
  Modal,
  Dropdown,
  notification,
  Tooltip,
} from "antd";
import {
  PlayCircleOutlined,
  SearchOutlined,
  DatabaseOutlined,
  ReloadOutlined,
  ExclamationCircleOutlined,
  DownloadOutlined,
  FileTextOutlined,
  CloudDownloadOutlined,
  CodeOutlined,
  BulbOutlined,
  ThunderboltOutlined,
  ClearOutlined,
} from "@ant-design/icons";
import { apiClient } from "../services/api";
import { DatabaseMetadata, TableMetadata } from "../types/metadata";
import { MetadataTree } from "../components/MetadataTree";
import { SqlEditor } from "../components/SqlEditor";
import { DatabaseSidebar } from "../components/DatabaseSidebar";
import { NaturalLanguageInput } from "../components/NaturalLanguageInput";

const { Text } = Typography;

interface QueryResult {
  columns: Array<{ name: string; dataType: string }>;
  rows: Array<Record<string, any>>;
  rowCount: number;
  executionTimeMs: number;
  sql: string;
}

export const Home: React.FC = () => {
  const [selectedDatabase, setSelectedDatabase] = useState<string | null>(null);
  const [metadata, setMetadata] = useState<DatabaseMetadata | null>(null);
  const [loading, setLoading] = useState(false);
  const [searchText, setSearchText] = useState("");
  const [sql, setSql] = useState("SELECT * FROM ");
  const [executing, setExecuting] = useState(false);
  const [queryResult, setQueryResult] = useState<QueryResult | null>(null);
  const [activeTab, setActiveTab] = useState<"manual" | "natural">("natural");
  const [generatingSql, setGeneratingSql] = useState(false);
  const [nlError, setNlError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [showExportSuggestion, setShowExportSuggestion] = useState(false);

  useEffect(() => {
    if (selectedDatabase) {
      loadMetadata();
    }
  }, [selectedDatabase]);

  const loadMetadata = async () => {
    if (!selectedDatabase) return;
    setLoading(true);
    try {
      const response = await apiClient.get<DatabaseMetadata>(
        `/api/v1/dbs/${selectedDatabase}`
      );
      setMetadata(response.data);
    } catch (error) {
      console.error("Failed to load metadata:", error);
      message.error("加载数据库元数据失败");
    } finally {
      setLoading(false);
    }
  };

  const executeSql = async (sqlToRun: string) => {
    if (!selectedDatabase || !sqlToRun.trim()) {
      message.warning("请输入 SQL 查询");
      return;
    }
    setExecuting(true);
    try {
      const response = await apiClient.post<QueryResult>(
        `/api/v1/dbs/${selectedDatabase}/query`,
        { sql: sqlToRun.trim() }
      );
      setQueryResult(response.data);
      message.success(
        `${response.data.rowCount} 行 · ${response.data.executionTimeMs}ms`
      );
      if (response.data.rowCount > 0) {
        setShowExportSuggestion(true);
      }
    } catch (error: any) {
      message.error(error.response?.data?.detail || "查询执行失败");
      setQueryResult(null);
    } finally {
      setExecuting(false);
    }
  };

  const handleExecuteQuery = () => executeSql(sql);

  const handleTableClick = (table: TableMetadata) => {
    const newSql = `SELECT * FROM ${table.name} LIMIT 100`;
    setSql(newSql);
    setActiveTab("manual");
    setTimeout(() => executeSql(newSql), 50);
  };

  const handleQuickAction = (sqlText: string) => {
    setSql(sqlText);
    setActiveTab("manual");
    setTimeout(() => executeSql(sqlText), 50);
  };

  const handleRefreshMetadata = async () => {
    if (!selectedDatabase) return;
    try {
      await apiClient.post(`/api/v1/dbs/${selectedDatabase}/refresh`);
      message.success("元数据已刷新");
      loadMetadata();
    } catch {
      message.error("刷新元数据失败");
    }
  };

  const handleGenerateSQL = async (prompt: string) => {
    if (!selectedDatabase) return;
    const exportFormat = detectExportIntent(prompt);
    if (exportFormat) {
      await handleNaturalLanguageExport(prompt, exportFormat);
      return;
    }
    setGeneratingSql(true);
    setNlError(null);
    try {
      const response = await apiClient.post<{ sql: string; explanation: string }>(
        `/api/v1/dbs/${selectedDatabase}/query/natural`,
        { prompt }
      );
      setSql(response.data.sql);
      setActiveTab("manual");
      // Auto-execute after SQL generated — no manual run needed
      setTimeout(() => executeSql(response.data.sql), 80);
      message.success("SQL 已生成并自动执行");
    } catch (error: any) {
      const errorMsg = error.response?.data?.detail || "生成 SQL 失败";
      setNlError(errorMsg);
      message.error(errorMsg);
    } finally {
      setGeneratingSql(false);
    }
  };

  // ===== Export functions =====

  const exportToCSV = () => {
    if (!queryResult) return;
    const headers = queryResult.columns.map((col) => col.name);
    const csvRows = [headers.join(",")];
    queryResult.rows.forEach((row) => {
      const values = headers.map((header) => {
        const value = row[header];
        if (value === null || value === undefined) return "";
        const s = String(value);
        if (s.includes(",") || s.includes('"') || s.includes("\n"))
          return `"${s.replace(/"/g, '""')}"`;
        return s;
      });
      csvRows.push(values.join(","));
    });
    const blob = new Blob(["\ufeff" + csvRows.join("\n")], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    const ts = new Date().toISOString().replace(/[:.]/g, "-").slice(0, -5);
    link.href = URL.createObjectURL(blob);
    link.download = `${selectedDatabase}_${ts}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
    message.success(`已导出 ${queryResult.rowCount} 行 CSV`);
  };

  const exportToJSON = () => {
    if (!queryResult) return;
    const blob = new Blob([JSON.stringify(queryResult.rows, null, 2)], {
      type: "application/json;charset=utf-8;",
    });
    const link = document.createElement("a");
    const ts = new Date().toISOString().replace(/[:.]/g, "-").slice(0, -5);
    link.href = URL.createObjectURL(blob);
    link.download = `${selectedDatabase}_${ts}.json`;
    link.click();
    URL.revokeObjectURL(link.href);
    message.success(`已导出 ${queryResult.rowCount} 行 JSON`);
  };

  const handleExportCSV = () => {
    if (!queryResult || queryResult.rows.length === 0) {
      message.warning("没有可导出的数据");
      return;
    }
    if (queryResult.rows.length > 10000) {
      Modal.confirm({
        title: "大数据量警告",
        icon: <ExclamationCircleOutlined />,
        content: `即将导出 ${queryResult.rowCount.toLocaleString()} 行数据，可能需要较长时间。继续？`,
        onOk: exportToCSV,
      });
    } else {
      exportToCSV();
    }
  };

  const handleExportJSON = () => {
    if (!queryResult || queryResult.rows.length === 0) {
      message.warning("没有可导出的数据");
      return;
    }
    if (queryResult.rows.length > 10000) {
      Modal.confirm({
        title: "大数据量警告",
        icon: <ExclamationCircleOutlined />,
        content: `即将导出 ${queryResult.rowCount.toLocaleString()} 行数据，可能需要较长时间。继续？`,
        onOk: exportToJSON,
      });
    } else {
      exportToJSON();
    }
  };

  const handleQueryAndExport = async (format: "csv" | "json") => {
    if (!selectedDatabase || !sql.trim()) {
      message.warning("请先输入 SQL 查询");
      return;
    }
    setExporting(true);
    try {
      const response = await apiClient.post(
        `/api/v1/dbs/${selectedDatabase}/query/export?format=${format}`,
        { sql: sql.trim() },
        { responseType: "blob" }
      );
      const cd = response.headers["content-disposition"];
      let filename = `${selectedDatabase}_export.${format}`;
      if (cd) {
        const m = cd.match(/filename="?(.+?)"?(?:;|$)/);
        if (m) filename = m[1];
      }
      const blob = new Blob([response.data]);
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = filename;
      link.click();
      URL.revokeObjectURL(link.href);
      const rowCount = response.headers["x-export-rows"];
      message.success(`已导出 ${rowCount || ""} 行 ${format.toUpperCase()}`);
    } catch (error: any) {
      let errorMsg = "查询并导出失败";
      if (error.response?.data instanceof Blob) {
        try {
          const text = await error.response.data.text();
          errorMsg = JSON.parse(text).detail || errorMsg;
        } catch {}
      } else {
        errorMsg = error.response?.data?.detail || errorMsg;
      }
      message.error(errorMsg);
    } finally {
      setExporting(false);
    }
  };

  const handleNaturalLanguageExport = async (prompt: string, format: "csv" | "json") => {
    if (!selectedDatabase) return;
    setExporting(true);
    setNlError(null);
    try {
      const response = await apiClient.post(
        `/api/v1/dbs/${selectedDatabase}/query/natural-export?format=${format}`,
        { prompt },
        { responseType: "blob", timeout: 300000 }
      );
      const cd = response.headers["content-disposition"];
      let filename = `${selectedDatabase}_nl_export.${format}`;
      if (cd) {
        const m = cd.match(/filename="?(.+?)"?(?:;|$)/);
        if (m) filename = m[1];
      }
      const blob = new Blob([response.data]);
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = filename;
      link.click();
      URL.revokeObjectURL(link.href);
      const generatedSql = response.headers["x-generated-sql"];
      if (generatedSql) {
        setSql(generatedSql);
        notification.success({
          message: "自然语言导出完成",
          description: (
            <div>
              <p style={{ marginBottom: 4 }}><strong>生成的 SQL：</strong></p>
              <code style={{ fontSize: 11, wordBreak: "break-all", display: "block", maxHeight: 60, overflow: "auto" }}>
                {generatedSql}
              </code>
            </div>
          ),
          duration: 8,
        });
      } else {
        message.success(`查询并导出完成 (${format.toUpperCase()})`);
      }
    } catch (error: any) {
      let errorMsg = "自然语言导出失败";
      if (error.response?.data instanceof Blob) {
        try {
          const text = await error.response.data.text();
          errorMsg = JSON.parse(text).detail || errorMsg;
        } catch {}
      } else {
        errorMsg = error.response?.data?.detail || errorMsg;
      }
      setNlError(errorMsg);
      message.error(errorMsg);
    } finally {
      setExporting(false);
    }
  };

  const detectExportIntent = (prompt: string): "csv" | "json" | null => {
    const lower = prompt.toLowerCase();
    const hasExport =
      lower.includes("导出") || lower.includes("export") ||
      lower.includes("下载") || lower.includes("download") ||
      lower.includes("保存") || lower.includes("save as");
    if (!hasExport) return null;
    if (lower.includes("json")) return "json";
    return "csv";
  };

  const tableColumns =
    queryResult?.columns.map((col) => ({
      title: col.name,
      dataIndex: col.name,
      key: col.name,
      ellipsis: true,
      width: 150,
      render: (val: any) =>
        val === null || val === undefined
          ? <span style={{ color: "#bfbfbf" }}>NULL</span>
          : String(val),
    })) || [];

  // ========== No database selected ==========
  if (!selectedDatabase) {
    return (
      <div style={{ display: "flex", height: "100vh", background: "#fafafa" }}>
        <DatabaseSidebar selectedDatabase={selectedDatabase} onSelectDatabase={setSelectedDatabase} />
        <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description={
              <Space direction="vertical" size={8}>
                <Text strong style={{ fontSize: 16, color: "#595959" }}>未选择数据库</Text>
                <Text type="secondary">从左侧添加数据库开始使用</Text>
              </Space>
            }
          />
        </div>
      </div>
    );
  }

  // ========== Loading ==========
  if (loading) {
    return (
      <div style={{ display: "flex", height: "100vh", background: "#fafafa" }}>
        <DatabaseSidebar selectedDatabase={selectedDatabase} onSelectDatabase={setSelectedDatabase} />
        <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <Spin size="large" tip="加载元数据中…" />
        </div>
      </div>
    );
  }

  if (!metadata) return null;

  // ========== Main layout ==========
  return (
    <div style={{ display: "flex", height: "100vh", background: "#f0f2f5", overflow: "hidden" }}>
      {/* ====== Col 1: Database Sidebar ====== */}
      <DatabaseSidebar selectedDatabase={selectedDatabase} onSelectDatabase={setSelectedDatabase} />

      {/* ====== Col 2: Schema Explorer ====== */}
      <div
        style={{
          width: 280,
          height: "100%",
          background: "#FFFFFF",
          borderRight: "1px solid #e8e8e8",
          display: "flex",
          flexDirection: "column",
          flexShrink: 0,
        }}
      >
        {/* DB header */}
        <div
          style={{
            padding: "12px 14px",
            background: "#fafafa",
            borderBottom: "1px solid #e8e8e8",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <Space size={6}>
            <DatabaseOutlined style={{ fontSize: 15, color: "#1677ff" }} />
            <Text strong style={{ fontSize: 14 }}>{selectedDatabase}</Text>
          </Space>
          <Tooltip title="刷新表结构">
            <Button icon={<ReloadOutlined />} size="small" onClick={handleRefreshMetadata} type="text" />
          </Tooltip>
        </div>

        {/* Search */}
        <div style={{ padding: "8px 10px", borderBottom: "1px solid #f0f0f0" }}>
          <Input
            placeholder="搜索表名、列名…"
            prefix={<SearchOutlined style={{ color: "#bfbfbf" }} />}
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            allowClear
            size="small"
          />
        </div>

        {/* Tree */}
        <div style={{ flex: 1, overflow: "auto", padding: "6px 4px", minHeight: 0 }}>
          <MetadataTree metadata={metadata} searchText={searchText} onTableClick={handleTableClick} />
        </div>

        {/* Quick Actions */}
        <div
          style={{
            padding: "10px 12px",
            background: "#fafafa",
            borderTop: "1px solid #e8e8e8",
            flexShrink: 0,
          }}
        >
          <Text
            type="secondary"
            style={{ fontSize: 11, fontWeight: 600, display: "block", marginBottom: 6 }}
          >
            快捷操作
          </Text>
          <Space direction="vertical" size={5} style={{ width: "100%" }}>
            <Button
              size="small"
              block
              type="dashed"
              icon={<FileTextOutlined />}
              onClick={() =>
                handleQuickAction(
                  "SELECT table_name, table_rows, engine FROM information_schema.tables WHERE table_schema = DATABASE() ORDER BY table_name;"
                )
              }
            >
              查看所有表
            </Button>
            <Button
              size="small"
              block
              type="dashed"
              icon={<DatabaseOutlined />}
              onClick={() =>
                handleQuickAction("SELECT @@version AS version, @@hostname AS host, DATABASE() AS current_db;")
              }
            >
              服务器信息
            </Button>
          </Space>
        </div>
      </div>

      {/* ====== Col 3: Workspace ====== */}
      <div
        style={{
          flex: 1,
          display: "flex",
          flexDirection: "column",
          height: "100%",
          overflow: "hidden",
        }}
      >
        {/* Top bar */}
        <div
          style={{
            height: 44,
            background: "#FFFFFF",
            borderBottom: "1px solid #e8e8e8",
            display: "flex",
            alignItems: "center",
            padding: "0 16px",
            gap: 10,
            flexShrink: 0,
          }}
        >
          <Space size={6}>
            <ThunderboltOutlined style={{ fontSize: 15, color: "#1677ff" }} />
            <Text strong style={{ fontSize: 14 }}>查询工作台</Text>
          </Space>
          <div style={{ flex: 1 }} />
          <Button
            size="small"
            icon={<ClearOutlined />}
            onClick={() => {
              setQueryResult(null);
              setSql("SELECT * FROM ");
            }}
          >
            清空
          </Button>
        </div>

        {/* Workspace body */}
        <div
          style={{
            flex: 1,
            overflow: "hidden",
            padding: 12,
            display: "flex",
            flexDirection: "column",
            gap: 10,
          }}
        >
          {/* ====== Query Editor Card ====== */}
          <div
            style={{
              background: "#FFFFFF",
              border: "1px solid #e8e8e8",
              borderRadius: 8,
              display: "flex",
              flexDirection: "column",
              flex: "0 0 45%",
              minHeight: 220,
              maxHeight: "55%",
              boxShadow: "0 1px 3px rgba(0,0,0,0.04)",
              overflow: "hidden",
            }}
          >
            {/* Tabs + Actions bar */}
            <div
              style={{
                padding: "0 12px",
                borderBottom: "1px solid #f0f0f0",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                minHeight: 42,
                flexShrink: 0,
              }}
            >
              <Tabs
                activeKey={activeTab}
                onChange={(key) => setActiveTab(key as "manual" | "natural")}
                items={[
                  {
                    key: "manual",
                    label: <Space size={5}><CodeOutlined /> SQL 编辑器</Space>,
                  },
                  {
                    key: "natural",
                    label: <Space size={5}><BulbOutlined /> 自然语言</Space>,
                  },
                ]}
                style={{ margin: 0 }}
                size="small"
              />
              <Space size={6}>
                <Dropdown
                  menu={{
                    items: [
                      { key: "csv", label: "运行并导出 CSV", icon: <FileTextOutlined /> },
                      { key: "json", label: "运行并导出 JSON", icon: <FileTextOutlined /> },
                    ],
                    onClick: ({ key }) => handleQueryAndExport(key as "csv" | "json"),
                  }}
                  disabled={!sql.trim() || activeTab !== "manual"}
                >
                  <Button
                    icon={<CloudDownloadOutlined />}
                    loading={exporting}
                    size="small"
                  >
                    运行并导出
                  </Button>
                </Dropdown>
                <Button
                  type="primary"
                  icon={<PlayCircleOutlined />}
                  onClick={handleExecuteQuery}
                  loading={executing}
                  disabled={activeTab !== "manual"}
                  size="small"
                >
                  运行
                </Button>
              </Space>
            </div>

            {/* Tab content */}
            <div style={{ flex: 1, padding: "10px 12px", minHeight: 0, overflow: "hidden" }}>
              {activeTab === "manual" ? (
                <SqlEditor
                  value={sql}
                  onChange={(value) => setSql(value || "")}
                  height="100%"
                />
              ) : (
                <NaturalLanguageInput
                  onGenerateSQL={handleGenerateSQL}
                  loading={generatingSql}
                  error={nlError}
                />
              )}
            </div>
          </div>

          {/* ====== Results Card ====== */}
          <div
            style={{
              background: "#FFFFFF",
              border: "1px solid #e8e8e8",
              borderRadius: 8,
              display: "flex",
              flexDirection: "column",
              flex: 1,
              minHeight: 0,
              overflow: "hidden",
              boxShadow: "0 1px 3px rgba(0,0,0,0.04)",
            }}
          >
            {/* Results header */}
            <div
              style={{
                padding: "8px 14px",
                borderBottom: "1px solid #f0f0f0",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                background: "#fafafa",
                flexShrink: 0,
              }}
            >
              <Space size={10}>
                <Text strong style={{ fontSize: 13 }}>查询结果</Text>
                {queryResult ? (
                  <Space size={5}>
                    <span style={{
                      background: "#e6f4ff", color: "#1677ff",
                      padding: "1px 8px", borderRadius: 10, fontSize: 11, fontWeight: 600,
                    }}>
                      {queryResult.rowCount} 行
                    </span>
                    <span style={{
                      background: "#f6ffed", color: "#52c41a",
                      padding: "1px 8px", borderRadius: 10, fontSize: 11, fontWeight: 600,
                    }}>
                      {queryResult.executionTimeMs}ms
                    </span>
                    <span style={{
                      background: "#f9f0ff", color: "#722ed1",
                      padding: "1px 8px", borderRadius: 10, fontSize: 11, fontWeight: 600,
                    }}>
                      {queryResult.columns.length} 列
                    </span>
                  </Space>
                ) : (
                  <Text type="secondary" style={{ fontSize: 12 }}>暂无查询结果</Text>
                )}
              </Space>
              <Space size={5}>
                <Button
                  size="small"
                  icon={<DownloadOutlined />}
                  onClick={handleExportCSV}
                  disabled={!queryResult || queryResult.rows.length === 0}
                >
                  CSV
                </Button>
                <Button
                  size="small"
                  icon={<DownloadOutlined />}
                  onClick={handleExportJSON}
                  disabled={!queryResult || queryResult.rows.length === 0}
                >
                  JSON
                </Button>
              </Space>
            </div>

            {/* Results body */}
            <div style={{ flex: 1, minHeight: 0, overflow: "auto" }}>
              {queryResult ? (
                queryResult.rows.length > 0 ? (
                  <Table
                    columns={tableColumns}
                    dataSource={queryResult.rows}
                    rowKey={(_record, index) => index?.toString() || "0"}
                    pagination={{
                      pageSize: 50,
                      showSizeChanger: true,
                      showTotal: (total) => `共 ${total} 行`,
                      pageSizeOptions: [10, 20, 50, 100],
                      size: "small",
                    }}
                    scroll={{ x: "max-content" }}
                    size="small"
                  />
                ) : (
                  <Empty
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                    description="查询执行成功，但未返回数据"
                    style={{ padding: "32px 0" }}
                  />
                )
              ) : (
                <Empty
                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                  description={
                    <Space direction="vertical" size={4} style={{ marginTop: 8 }}>
                      <Text type="secondary" style={{ fontSize: 13 }}>
                        输入 SQL 并点击运行查看结果
                      </Text>
                      <Text type="secondary" style={{ fontSize: 12 }}>
                        或点击左侧表名自动查询
                      </Text>
                    </Space>
                  }
                  style={{ padding: "24px 0" }}
                />
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ====== Export Suggestion Modal ====== */}
      <Modal
        title={
          <Space>
            <DownloadOutlined style={{ color: "#1677ff" }} />
            <span>导出查询结果？</span>
          </Space>
        }
        open={showExportSuggestion}
        onCancel={() => setShowExportSuggestion(false)}
        footer={[
          <Button key="cancel" onClick={() => setShowExportSuggestion(false)}>
            暂不导出
          </Button>,
          <Button
            key="json"
            icon={<FileTextOutlined />}
            onClick={() => { setShowExportSuggestion(false); handleExportJSON(); }}
          >
            导出 JSON
          </Button>,
          <Button
            key="csv"
            type="primary"
            icon={<FileTextOutlined />}
            onClick={() => { setShowExportSuggestion(false); handleExportCSV(); }}
          >
            导出 CSV
          </Button>,
        ]}
      >
        <p>
          查询返回 <strong>{queryResult?.rowCount}</strong> 行，耗时{" "}
          <strong>{queryResult?.executionTimeMs}ms</strong>。
        </p>
        <p style={{ color: "#666", marginBottom: 0 }}>
          是否将结果导出为文件？
        </p>
      </Modal>
    </div>
  );
};
