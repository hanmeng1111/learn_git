/** Natural language query input component. */

import React, { useState } from "react";
import { Input, Button, Space, Typography, Alert } from "antd";
import { SendOutlined, LoadingOutlined } from "@ant-design/icons";

const { TextArea } = Input;
const { Text } = Typography;

interface NaturalLanguageInputProps {
  onGenerateSQL: (prompt: string) => void;
  loading?: boolean;
  error?: string | null;
}

export const NaturalLanguageInput: React.FC<NaturalLanguageInputProps> = ({
  onGenerateSQL,
  loading = false,
  error = null,
}) => {
  const [prompt, setPrompt] = useState("");

  const handleSubmit = () => {
    if (prompt.trim()) {
      onGenerateSQL(prompt.trim());
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
      handleSubmit();
    }
  };

  return (
    <Space direction="vertical" style={{ width: "100%" }} size={10}>
      <TextArea
        value={prompt}
        onChange={(e) => setPrompt(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={"用自然语言描述你要查询的内容…\n例如：查询所有用户信息\n例如：统计每天的成功数和失败数\n例如：查询用户表并导出为CSV"}
        rows={5}
        style={{
          fontSize: 14,
          borderRadius: 6,
        }}
        disabled={loading}
      />

      {error && (
        <Alert
          message="生成失败"
          description={error}
          type="error"
          closable
          style={{ borderRadius: 6 }}
        />
      )}

      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <Text type="secondary" style={{ fontSize: 12 }}>
          Ctrl+Enter 生成 SQL · 输入"导出为CSV"可一键导出
        </Text>
        <Button
          type="primary"
          icon={loading ? <LoadingOutlined /> : <SendOutlined />}
          onClick={handleSubmit}
          loading={loading}
          disabled={!prompt.trim() || loading}
          size="middle"
        >
          生成 SQL
        </Button>
      </div>
    </Space>
  );
};
