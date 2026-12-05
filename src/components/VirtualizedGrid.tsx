"use client";

import React, { useMemo } from "react";
import { Grid } from "react-window";
import { AutoSizer } from "react-virtualized-auto-sizer";

interface VirtualizedGridProps<T> {
  items: T[];
  itemHeight: number;
  columnWidth: number;
  minColumns: number;
  maxColumns: number;
  children: (item: T, index: number) => React.ReactNode;
  className?: string;
  overscanCount?: number;
}

export function VirtualizedGrid<T>({
  items,
  itemHeight,
  columnWidth,
  minColumns = 2,
  maxColumns = 4,
  children,
  className = "",
  overscanCount = 2,
}: VirtualizedGridProps<T>) {
  const columnCount = useMemo(() => {
    if (typeof window === "undefined") return maxColumns;
    const width = window.innerWidth;
    if (width < 640) return minColumns;
    if (width < 1024) return 3;
    return maxColumns;
  }, [minColumns, maxColumns]);

  const rowCount = useMemo(() => Math.ceil(items.length / columnCount), [items.length, columnCount]);

  const Cell = useMemo(() => {
    return ({ columnIndex, rowIndex, style }: { columnIndex: number; rowIndex: number; style: React.CSSProperties }) => {
      const index = rowIndex * columnCount + columnIndex;
      if (index >= items.length) return <div style={style} />;
      return <div style={style}>{children(items[index], index)}</div>;
    };
  }, [items, columnCount, children]);

  const GridComponent = useMemo(() => {
    return ({ width, height }: { width: number | undefined; height: number | undefined }) => {
      if (width === undefined || height === undefined) return null;
      return (
        <div className={className} style={{ width, height }}>
          <Grid
            cellComponent={Cell}
            // @ts-ignore - cellProps type mismatch, empty props are fine
            cellProps={{}}
            columnCount={columnCount}
            columnWidth={columnWidth}
            rowCount={rowCount}
            rowHeight={itemHeight}
            overscanCount={overscanCount}
            style={{ width, height }}
          />
        </div>
      );
    };
  }, [columnCount, columnWidth, rowCount, itemHeight, className, Cell, overscanCount]);

  return <AutoSizer ChildComponent={GridComponent} />;
}