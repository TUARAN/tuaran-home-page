export const USERS_DIRECTORY_PAGE_SIZE = 10

export function paginateUserDirectory(rows, offset = 0, pageSize = USERS_DIRECTORY_PAGE_SIZE) {
  const list = Array.isArray(rows) ? rows : []
  const parsedSize = Math.trunc(Number(pageSize))
  const size = Number.isFinite(parsedSize) && parsedSize > 0 ? parsedSize : USERS_DIRECTORY_PAGE_SIZE
  const total = list.length
  const parsedOffset = Math.trunc(Number(offset))
  const rawOffset = Number.isFinite(parsedOffset) ? Math.max(0, parsedOffset) : 0
  const maxOffset = total === 0 ? 0 : Math.floor((total - 1) / size) * size
  const pageOffset = Math.min(rawOffset, maxOffset)
  return {
    offset: pageOffset,
    pageSize: size,
    total,
    rows: list.slice(pageOffset, pageOffset + size),
  }
}
