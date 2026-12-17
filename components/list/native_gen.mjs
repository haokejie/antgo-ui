// Code generated from antd 6.7.4 es/list/index.js. DO NOT EDIT.
/* MIT LICENSE

Copyright (c) 2015-present Ant UED, https://xtech.antfin.com/

Permission is hereby granted, free of charge, to any person obtaining
a copy of this software and associated documentation files (the
"Software"), to deal in the Software without restriction, including
without limitation the rights to use, copy, modify, merge, publish,
distribute, sublicense, and/or sell copies of the Software, and to
permit persons to whom the Software is furnished to do so, subject to
the following conditions:

The above copyright notice and this permission notice shall be
included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE
LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION
OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION
WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
 */
import mergeProps from "@rc-component/util/es/mergeProps";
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
