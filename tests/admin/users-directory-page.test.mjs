import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

import { paginateUserDirectory, USERS_DIRECTORY_PAGE_SIZE } from '../../lib/admin/userDirectoryPage.js'

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8')

test('user directory page size is 10 and clamps past the last page', () => {
  assert.equal(USERS_DIRECTORY_PAGE_SIZE, 10)
  const rows = Array.from({ length: 23 }, (_, index) => ({ id: `u${index + 1}` }))
  const first = paginateUserDirectory(rows, 0)
  assert.equal(first.rows.length, 10)
  assert.equal(first.rows[0].id, 'u1')
  assert.equal(first.total, 23)

  const second = paginateUserDirectory(rows, 10)
  assert.equal(second.rows[0].id, 'u11')
  assert.equal(second.rows.length, 10)

  const last = paginateUserDirectory(rows, 20)
  assert.deepEqual(last.rows.map((row) => row.id), ['u21', 'u22', 'u23'])

  const overflow = paginateUserDirectory(rows, 90)
  assert.equal(overflow.offset, 20)
  assert.deepEqual(overflow.rows.map((row) => row.id), ['u21', 'u22', 'u23'])

  const empty = paginateUserDirectory([], 10)
  assert.equal(empty.offset, 0)
  assert.deepEqual(empty.rows, [])
})

test('users console pages the directory with a compact table that keeps actions in one row', async () => {
  const [consoleSource, tableSource] = await Promise.all([
    read('../../app/(admin)/admin/users/UsersConsole.jsx'),
    read('../../app/(admin)/components/ui/DataTable.jsx'),
  ])

  assert.match(consoleSource, /USERS_DIRECTORY_PAGE_SIZE/)
  assert.match(consoleSource, /paginateUserDirectory/)
  assert.match(consoleSource, /AdminPagination/)
  assert.match(consoleSource, /pagedUsers\.rows/)
  assert.match(consoleSource, /compact/)
  assert.match(consoleSource, /setUsersOffset\(0\)/)
  assert.doesNotMatch(consoleSource, /max-md:flex-col/)
  assert.match(consoleSource, /h-6 w-6/)
  assert.match(consoleSource, /!h-7/)
  assert.match(consoleSource, /flex flex-nowrap items-center gap-1\.5 whitespace-nowrap/)

  assert.match(tableSource, /compact = false/)
  assert.match(tableSource, /headPad = compact \? 'px-2 py-1'/)
  assert.match(tableSource, /cellPad = compact \? 'px-2 py-1'/)
  assert.match(tableSource, /compact \? 'text-xs' : 'text-\[13px\]'/)
})
