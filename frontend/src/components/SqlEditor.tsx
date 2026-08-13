/** Monaco-based SQL editor component with local fallback. */

import { useRef, useState, useEffect } from "react";
import Editor, { type Monaco } from "@monaco-editor/react";
import type { editor } from "monaco-editor";
import { Spin, Input, Button, Space, Typography } from "antd";
import { ReloadOutlined, ExclamationCircleOutlined } from "@ant-design/icons";

interface SqlEditorProps {
  value: string;
  onChange?: (value: string | undefined) => void;
  height?: string;
  readOnly?: boolean;
}

const { Text } = Typography;

export const SqlEditor: React.FC<SqlEditorProps> = ({
  value,
  onChange,
  height = "200px",
  readOnly = false,
}) => {
  const editorRef = useRef<editor.IStandaloneCodeEditor | null>(null);
  const monacoRef = useRef<Monaco | null>(null);
  const [editorReady, setEditorReady] = useState(false);
  const [loadError, setLoadError] = useState(false);

  // Fallback: if Monaco fails to mount within 10s, show a plain textarea
  useEffect(() => {
    const timer = setTimeout(() => {
      if (!editorReady) setLoadError(true);
    }, 10000);
    return () => clearTimeout(timer);
  }, [editorReady]);

  const handleEditorDidMount = (
    editor: editor.IStandaloneCodeEditor,
    monaco: Monaco
  ) => {
    editorRef.current = editor;
    monacoRef.current = monaco;
    setEditorReady(true);

    monaco.languages.setLanguageConfiguration("sql", {
      comments: {
        lineComment: "--",
        blockComment: ["/*", "*/"],
      },
      brackets: [
        ["{", "}"],
        ["[", "]"],
        ["(", ")"],
      ],
      autoClosingPairs: [
        { open: "{", close: "}" },
        { open: "[", close: "]" },
        { open: "(", close: ")" },
        { open: '"', close: '"' },
        { open: "'", close: "'" },
      ],
      surroundingPairs: [
        { open: "{", close: "}" },
        { open: "[", close: "]" },
        { open: "(", close: ")" },
        { open: '"', close: '"' },
        { open: "'", close: "'" },
      ],
    });

    monaco.languages.setMonarchTokensProvider("sql", {
      keywords: [
        "SELECT", "FROM", "WHERE", "JOIN", "INNER", "LEFT", "RIGHT", "OUTER",
        "ON", "AS", "AND", "OR", "NOT", "IN", "LIKE", "BETWEEN", "IS", "NULL",
        "ORDER", "BY", "GROUP", "HAVING", "LIMIT", "OFFSET", "DISTINCT",
        "COUNT", "SUM", "AVG", "MAX", "MIN", "CASE", "WHEN", "THEN", "ELSE", "END",
        "INSERT", "UPDATE", "DELETE", "CREATE", "ALTER", "DROP", "TABLE",
        "INDEX", "VIEW", "DATABASE", "UNION", "ALL", "EXISTS",
      ],
      operators: [
        "=", ">", "<", "!", "~", "?", ":", "==", "<=", ">=", "!=",
        "&&", "||", "++", "--", "+", "-", "*", "/", "&", "|", "^", "%",
      ],
      tokenizer: {
        root: [
          [/[a-z_$][\w$]*/, { cases: { "@keywords": "keyword", "@default": "identifier" } }],
          [/[ \t\r\n]+/, "white"],
          [/--.*$/, "comment"],
          [/\/\*/, "comment", "@comment"],
          [/[=><!~?&|+\-*\/%^]/, "operator"],
          [/["']/, "string", "@string"],
          [/\d*\.\d+([eE][\-+]?\d+)?/, "number.float"],
          [/0[xX][0-9a-fA-F]+/, "number.hex"],
          [/\d+/, "number"],
        ],
        comment: [
          [/[^/*]+/, "comment"],
          [/\/\*/, "comment", "@push"],
          [/\*\//, "comment", "@pop"],
          [/[/*]/, "comment"],
        ],
        string: [
          [/[^\\"']+/, "string"],
          [/\\./, "string.escape.invalid"],
          [/"'/, "string", "@pop"],
        ],
      },
    });
  };

  const retryLoad = () => {
    setLoadError(false);
    setEditorReady(false);
    window.location.reload();
  };

  // Fallback textarea when Monaco fails to load
  if (loadError) {
    return (
      <div
        style={{
          height,
          display: "flex",
          flexDirection: "column",
          gap: 8,
        }}
      >
        <Space>
          <ExclamationCircleOutlined style={{ color: "#faad14" }} />
          <Text type="warning">代码编辑器加载失败，已降级为文本框</Text>
          <Button size="small" icon={<ReloadOutlined />} onClick={retryLoad}>
            重试
          </Button>
        </Space>
        <Input.TextArea
          value={value}
          onChange={(e) => onChange?.(e.target.value)}
          readOnly={readOnly}
          style={{
            flex: 1,
            fontFamily: "'JetBrains Mono', 'Fira Code', Consolas, monospace",
            fontSize: 14,
            lineHeight: "21px",
            resize: "none",
          }}
        />
      </div>
    );
  }

  return (
    <Editor
      height={height}
      defaultLanguage="sql"
      value={value}
      onChange={onChange}
      theme="vs"
      options={{
        readOnly,
        minimap: { enabled: false },
        scrollBeyondLastLine: false,
        fontSize: 14,
        lineNumbers: "on",
        roundedSelection: true,
        cursorStyle: "line",
        automaticLayout: true,
        tabSize: 2,
        wordWrap: "on",
        lineHeight: 21,
        padding: { top: 8, bottom: 8 },
        smoothScrolling: true,
        cursorBlinking: "smooth",
        renderLineHighlight: "all",
      }}
      onMount={handleEditorDidMount}
      loading={
        <div
          style={{
            height: "100%",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            background: "#fafafa",
            gap: 12,
            borderRadius: 4,
          }}
        >
          <Spin size="small" />
          <span style={{ fontSize: 13, color: "#8c8c8c" }}>正在加载编辑器…</span>
        </div>
      }
    />
  );
};
