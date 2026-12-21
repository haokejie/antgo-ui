function mergeProps(...parts) {
  const result = {};
  for (const item of parts)
    if (item)
      for (const [key, value] of Object.entries(item)) if (value !== undefined) result[key] = value;
  return result;
}
export function prepareList({
  length,
  pagination,
  paginationCurrent,
  paginationSize,
  grid,
  currentBreakpoint,
}) {
  // Only the source indices for the visible page cross the Go/JS boundary.
  // Normalize slice offsets with the same truncation and negative-index rules as Array.slice.
  const index = (n) => {
    const i = Math.trunc(n) || 0;
    return i < 0 ? Math.max(length + i, 0) : Math.min(i, length);
  };
  const dataSource = {
    length,
    slice(start = 0, end = length) {
      const first = index(start);
      return Array.from({ length: index(end) - first }, (_, i) => first + i);
    },
  };
  const defaultPaginationProps = {
    current: 1,
    total: 0,
    position: "bottom",
  };
  const paginationProps = mergeProps(
    defaultPaginationProps,
    {
      total: dataSource.length,
      current: paginationCurrent,
      pageSize: paginationSize,
    },
    pagination || {},
  );
  const largestPage = Math.ceil(paginationProps.total / paginationProps.pageSize);
  paginationProps.current = Math.min(paginationProps.current, largestPage);
  const pageStart = (paginationProps.current - 1) * paginationProps.pageSize;
  const splitDataSource =
    pagination && dataSource.length > pageStart
      ? dataSource.slice(pageStart, pageStart + paginationProps.pageSize)
      : dataSource;
  const colStyle = (() => {
    if (!grid) {
      return undefined;
    }
    const columnCount =
      currentBreakpoint && grid[currentBreakpoint] ? grid[currentBreakpoint] : grid.column;
    if (columnCount) {
      return {
        width: `${100 / columnCount}%`,
        maxWidth: `${100 / columnCount}%`,
      };
    }
  })();
  return {
    current: paginationProps.current,
    pageSize: paginationProps.pageSize,
    total: paginationProps.total,
    position: paginationProps.position,
    indices: splitDataSource === dataSource ? dataSource.slice() : splitDataSource,
    colStyle: colStyle ?? null,
  };
}
