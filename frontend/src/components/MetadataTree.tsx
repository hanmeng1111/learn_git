/** Database metadata tree view component with search and click support. */

import React, { useMemo } from "react";
import { Tree, Tag, Typography, Empty } from "antd";
import { TableOutlined } from "@ant-design/icons";
import { DatabaseMetadata, TableMetadata } from "../types/metadata";

const { Text } = Typography;

interface MetadataTreeProps {
  metadata: DatabaseMetadata;
  searchText?: string;
  onTableClick?: (table: TableMetadata) => void;
}

export const MetadataTree: React.FC<MetadataTreeProps> = ({
  metadata,
  searchText = "",
  onTableClick,
}) => {
  const { tables, views } = metadata;

  const filterItems = (items: TableMetadata[]) => {
    if (!searchText) return items;
    const lower = searchText.toLowerCase();
    return items.filter(
      (item) =>
        item.name.toLowerCase().includes(lower) ||
        item.columns.some((col) => col.name.toLowerCase().includes(lower))
    );
  };

  const buildTreeData = (items: TableMetadata[], type: "table" | "view") => {
    const filtered = filterItems(items);
    return filtered.map((item) => ({
      title: (
        <span
          onClick={(e) => {
            e.stopPropagation();
            onTableClick?.(item);
          }}
          style={{
            cursor: onTableClick ? "pointer" : "default",
            fontSize: "13px",
            fontWeight: 500,
            display: "inline-flex",
            alignItems: "center",
            gap: 5,
          }}
        >
          <TableOutlined style={{ fontSize: 11, color: "#8c8c8c" }} />
          <span style={{ color: "#262626" }}>{item.name}</span>
          {item.rowCount !== null && item.rowCount !== undefined && (
            <span style={{ fontSize: 11, color: "#8c8c8c", fontWeight: 400 }}>
              · {item.rowCount.toLocaleString()} 行
            </span>
          )}
        </span>
      ),
      key: `${type}-${item.name}`,
      children: item.columns.map((col) => ({
        title: (
          <span style={{ fontSize: "12px", display: "inline-flex", alignItems: "center", gap: 5 }}>
            <span style={{ color: "#595959" }}>{col.name}</span>
            <Tag style={{ margin: 0, fontSize: "10px", lineHeight: "16px", padding: "0 4px" }}>
              {col.dataType}
            </Tag>
            {col.primaryKey && (
              <Tag color="red" style={{ margin: 0, fontSize: "10px", lineHeight: "16px", padding: "0 4px" }}>
                PK
              </Tag>
            )}
            {!col.nullable && (
              <Tag color="orange" style={{ margin: 0, fontSize: "10px", lineHeight: "16px", padding: "0 4px" }}>
                非空
              </Tag>
            )}
          </span>
        ),
        key: `${type}-${item.name}-${col.name}`,
        isLeaf: true,
      })),
    }));
  };

  const filteredTables = filterItems(tables);
  const filteredViews = filterItems(views);

  const treeData = useMemo(
    () => [
      {
        title: (
          <span style={{ fontSize: 11, fontWeight: 700, color: "#8c8c8c", textTransform: "uppercase", letterSpacing: "0.03em" }}>
            数据表 ({filteredTables.length})
          </span>
        ),
        key: "tables-group",
        children: buildTreeData(tables, "table"),
      },
      ...(filteredViews.length > 0
        ? [{
            title: (
              <span style={{ fontSize: 11, fontWeight: 700, color: "#8c8c8c", textTransform: "uppercase", letterSpacing: "0.03em" }}>
                视图 ({filteredViews.length})
              </span>
            ),
            key: "views-group",
            children: buildTreeData(views, "view"),
          }]
        : []),
    ],
    [tables, views, searchText]
  );

  if (filteredTables.length === 0 && filteredViews.length === 0) {
    return (
      <Empty
        image={Empty.PRESENTED_IMAGE_SIMPLE}
        description={
          <Text type="secondary" style={{ fontSize: 13 }}>
            {searchText ? `未找到匹配"${searchText}"的表` : "此数据库中没有表"}
          </Text>
        }
        style={{ padding: "32px 0" }}
      />
    );
  }

  return (
    <div style={{ height: "100%", overflow: "auto" }}>
      <Tree
        treeData={treeData}
        defaultExpandAll={false}
        showLine={{ showLeafIcon: false }}
        blockNode
        style={{ fontSize: "13px", background: "transparent" }}
      />
    </div>
  );
};
