/**
 * 轻量数据表。
 *  columns: [{ key, header, align?, width?, hideSm?, render?(row), thClassName?, tdClassName? }]
 *  rows:    任意对象数组
 *  rowKey:  (row, i) => string
 *  tableClassName: 传给 <table> 的额外 class，用于特定表格控制 table-layout / min-width
 *  compact: 收紧单元格内边距与字号，让一页行能落在视窗内
 *  selection: 可选多选列 { selectedKeys, onToggleRow, onToggleAll, selectAllRef, allSelected, someSelected, isSelectable?(row) }
 */
export default function DataTable({
  columns,
  rows,
  rowKey,
  empty = null,
  className = '',
  tableClassName = '',
  selection = null,
  compact = false,
}) {
  if (!rows?.length && empty) return empty
  const scrollableTable = /\bmin-w-\[/.test(tableClassName)
  const selectableRows = selection
    ? rows.filter((row, i) => (selection.isSelectable ? selection.isSelectable(row, i) : true))
    : []
  const showSelection = Boolean(selection && selectableRows.length)
  const headPad = compact ? 'px-2 py-1' : 'px-3 py-2'
  const cellPad = compact ? 'px-2 py-1' : 'px-3 py-2.5'
  return (
    <div
      className={`admin-data-table max-w-full overflow-x-auto overscroll-x-contain touch-pan-x ${className}`}
    >
      <table
        className={`border-collapse ${compact ? 'text-xs' : 'text-[13px]'} ${scrollableTable ? 'w-max max-w-none' : 'w-full min-w-0'} ${tableClassName}`}
      >
        <thead>
          <tr className="border-b border-[#eceee6] dark:border-[#1b2430]">
            {showSelection ? (
              <th className={`w-10 whitespace-nowrap ${headPad} text-center font-medium text-[#82847a] dark:text-gray-500`}>
                <input
                  ref={selection.selectAllRef}
                  type="checkbox"
                  className="h-4 w-4 accent-[#15140f]"
                  checked={selection.allSelected}
                  aria-label="全选本页"
                  onChange={(event) => selection.onToggleAll(event.target.checked)}
                />
              </th>
            ) : null}
            {columns.map((col) => (
              <th
                key={col.key}
                style={
                  col.width || col.minWidth
                    ? { width: col.width, minWidth: col.minWidth }
                    : undefined
                }
                className={`whitespace-nowrap ${headPad} font-medium text-[#82847a] dark:text-gray-500 ${
                  col.hideSm ? 'hidden sm:table-cell' : ''
                } ${
                  col.align === 'right' ? 'text-right' : col.align === 'center' ? 'text-center' : 'text-left'
                } ${col.thClassName || ''}`}
              >
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr
              key={rowKey ? rowKey(row, i) : i}
              className="border-b border-[#f1f2ec] last:border-0 hover:bg-[#fafbf6] dark:border-[#161e29] dark:hover:bg-[#0e141d]"
            >
              {showSelection ? (
                <td className={`w-10 ${cellPad} text-center align-middle`}>
                  {selection.isSelectable?.(row, i) ? (
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-[#15140f]"
                      checked={selection.selectedKeys.has(rowKey ? rowKey(row, i) : String(i))}
                      aria-label="选择任务"
                      onChange={() => selection.onToggleRow(rowKey ? rowKey(row, i) : String(i))}
                    />
                  ) : (
                    <span className="inline-block h-4 w-4" aria-hidden="true" />
                  )}
                </td>
              ) : null}
              {columns.map((col) => (
                <td
                  key={col.key}
                  className={`${cellPad} align-middle text-[#3f4039] dark:text-gray-200 ${
                    col.hideSm ? 'hidden sm:table-cell' : ''
                  } ${
                    col.align === 'right' ? 'text-right' : col.align === 'center' ? 'text-center' : 'text-left'
                  } ${col.tdClassName || ''}`}
                >
                  {col.render ? col.render(row) : row[col.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
