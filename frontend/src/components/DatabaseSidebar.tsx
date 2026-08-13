/** Custom sidebar for database management. */

import React, { useState, useEffect } from "react";
import {
  Button,
  List,
  Space,
  Typography,
  Input,
  Modal,
  Form,
  message,
  Popconfirm,
} from "antd";
import {
  PlusOutlined,
  DatabaseOutlined,
  DeleteOutlined,
  CheckCircleFilled,
  ExclamationCircleFilled,
} from "@ant-design/icons";
import { apiClient } from "../services/api";

const { Text } = Typography;

interface Database {
  name: string;
  url: string;
  description?: string;
  status: string;
}

interface DatabaseSidebarProps {
  selectedDatabase: string | null;
  onSelectDatabase: (dbName: string) => void;
}

export const DatabaseSidebar: React.FC<DatabaseSidebarProps> = ({
  selectedDatabase,
  onSelectDatabase,
}) => {
  const [databases, setDatabases] = useState<Database[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [form] = Form.useForm();

  useEffect(() => {
    loadDatabases();
  }, []);

  const loadDatabases = async () => {
    setLoading(true);
    try {
      const response = await apiClient.get<Database[]>("/api/v1/dbs");
      setDatabases(response.data);
      if (!selectedDatabase && response.data.length > 0) {
        onSelectDatabase(response.data[0]?.name || "");
      }
    } catch (error) {
      message.error("加载数据库列表失败");
    } finally {
      setLoading(false);
    }
  };

  const handleAddDatabase = async (values: any) => {
    try {
      await apiClient.put(`/api/v1/dbs/${values.name}`, {
        url: values.url,
        description: values.description,
      });
      message.success("数据库添加成功");
      setModalOpen(false);
      form.resetFields();
      loadDatabases();
    } catch (error: any) {
      message.error(error.response?.data?.detail || "添加数据库失败");
    }
  };

  const handleDeleteDatabase = async (dbName: string) => {
    try {
      await apiClient.delete(`/api/v1/dbs/${dbName}`);
      message.success("数据库已删除");
      if (selectedDatabase === dbName) {
        const remaining = databases.filter((db) => db.name !== dbName);
        onSelectDatabase(remaining.length > 0 ? remaining[0]?.name || "" : "");
      }
      loadDatabases();
    } catch (error: any) {
      message.error(error.response?.data?.detail || "删除数据库失败");
    }
  };

  return (
    <div
      style={{
        width: 220,
        height: "100%",
        background: "#FFFFFF",
        borderRight: "1px solid #e8e8e8",
        display: "flex",
        flexDirection: "column",
        flexShrink: 0,
      }}
    >
      {/* Header */}
      <div
        style={{
          padding: "16px 14px",
          borderBottom: "1px solid #e8e8e8",
          background: "#fafafa",
        }}
      >
        <Space direction="vertical" size={10} style={{ width: "100%" }}>
          <Space size={8}>
            <DatabaseOutlined style={{ fontSize: 18, color: "#1677ff" }} />
            <Text strong style={{ fontSize: 14 }}>
              DB Query Tool
            </Text>
          </Space>
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => setModalOpen(true)}
            block
            size="middle"
          >
            添加数据库
          </Button>
        </Space>
      </div>

      {/* Database List */}
      <div style={{ flex: 1, overflow: "auto", padding: "12px 10px" }}>
        <List
          loading={loading}
          dataSource={databases}
          renderItem={(db) => (
            <List.Item
              style={{
                padding: "10px 12px",
                marginBottom: 6,
                border: selectedDatabase === db.name
                  ? "1px solid #1677ff"
                  : "1px solid #f0f0f0",
                borderRadius: 6,
                background: selectedDatabase === db.name ? "#e6f4ff" : "#FFFFFF",
                cursor: "pointer",
                transition: "all 120ms ease-in-out",
              }}
              onClick={() => onSelectDatabase(db.name)}
              onMouseEnter={(e) => {
                if (selectedDatabase !== db.name) {
                  e.currentTarget.style.background = "#fafafa";
                  e.currentTarget.style.borderColor = "#d9d9d9";
                }
              }}
              onMouseLeave={(e) => {
                if (selectedDatabase !== db.name) {
                  e.currentTarget.style.background = "#FFFFFF";
                  e.currentTarget.style.borderColor = "#f0f0f0";
                }
              }}
            >
              <Space
                direction="vertical"
                size={2}
                style={{ width: "100%", userSelect: "none" }}
              >
                <Space style={{ width: "100%", justifyContent: "space-between" }}>
                  <Space size={6}>
                    {db.status === "active" ? (
                      <CheckCircleFilled style={{ color: "#52c41a", fontSize: 12 }} />
                    ) : (
                      <ExclamationCircleFilled style={{ color: "#ff4d4f", fontSize: 12 }} />
                    )}
                    <Text strong style={{ fontSize: 13 }}>
                      {db.name}
                    </Text>
                  </Space>
                  <Popconfirm
                    title="删除数据库"
                    description="确定要删除此数据库连接吗？"
                    onConfirm={(e) => {
                      e?.stopPropagation();
                      handleDeleteDatabase(db.name);
                    }}
                    onCancel={(e) => e?.stopPropagation()}
                    okText="确定"
                    cancelText="取消"
                  >
                    <Button
                      type="text"
                      size="small"
                      icon={<DeleteOutlined />}
                      onClick={(e) => e.stopPropagation()}
                      danger
                      style={{ padding: "0 4px" }}
                    />
                  </Popconfirm>
                </Space>
                {db.description && (
                  <Text type="secondary" style={{ fontSize: 11 }}>
                    {db.description}
                  </Text>
                )}
              </Space>
            </List.Item>
          )}
        />
      </div>

      {/* Add Database Modal */}
      <Modal
        title="添加新数据库"
        open={modalOpen}
        onCancel={() => {
          setModalOpen(false);
          form.resetFields();
        }}
        footer={null}
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={handleAddDatabase}
          style={{ marginTop: 24 }}
        >
          <Form.Item
            label="数据库名称"
            name="name"
            rules={[
              { required: true, message: "请输入数据库名称" },
              {
                pattern: /^[a-zA-Z0-9_-]+$/,
                message: "仅允许字母、数字、连字符和下划线",
              },
            ]}
          >
            <Input placeholder="例如：my-database" size="large" />
          </Form.Item>

          <Form.Item
            label="连接 URL"
            name="url"
            rules={[
              { required: true, message: "请输入连接 URL" },
              {
                pattern: /^(postgresql|mysql):\/\/.+/,
                message: "必须是有效的 PostgreSQL 或 MySQL URL",
              },
            ]}
          >
            <Input
              placeholder="mysql://user:password@host:3306/dbname"
              size="large"
            />
          </Form.Item>

          <Form.Item label="描述（可选）" name="description">
            <Input.TextArea
              placeholder="简要描述此数据库"
              rows={2}
              maxLength={200}
            />
          </Form.Item>

          <Form.Item style={{ marginBottom: 0 }}>
            <Space style={{ width: "100%", justifyContent: "flex-end" }}>
              <Button onClick={() => setModalOpen(false)}>取消</Button>
              <Button type="primary" htmlType="submit" size="large">
                添加
              </Button>
            </Space>
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};
