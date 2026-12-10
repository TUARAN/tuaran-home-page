#!/usr/bin/env python3
"""Parse local progress-memo workbooks into a private preview directory.

The output stays outside the repo. Cell text and page images are for the private
R2 upload, not for git.
"""

import argparse
import hashlib
import json
import re
import subprocess
import zipfile
from pathlib import Path
from xml.etree import ElementTree as ET

M = '{http://schemas.openxmlformats.org/spreadsheetml/2006/main}'
ROW_CAP = 120
COL_CAP = 8
SHEET_CAP = 4
IMAGE_CAP = 8
WIDTH_CAP = 1400
HEIGHT_CAP = 8000


def clean(text):
    return re.sub(r'\s+', ' ', text or '').strip()


def when(stem):
    if stem == '更早备忘':
        return '2000-01-01', '更早'
    match = re.search(r'(20\d{2})(\d{2})(\d{2})', stem)
    if match and 1 <= int(match.group(2)) <= 12 and 1 <= int(match.group(3)) <= 31:
        key = f'{match.group(1)}-{match.group(2)}-{match.group(3)}'
        return key, key
    match = re.search(r'(20\d{2})年(\d{1,2})月', stem)
    if match and 1 <= int(match.group(2)) <= 12:
        key = f'{match.group(1)}-{int(match.group(2)):02d}-01'
        return key, key[:7]
    match = re.match(r'(\d{2})Q([1-4])', stem)
    if match:
        year = 2000 + int(match.group(1))
        quarter = int(match.group(2))
        key = {1: f'{year}-03-31', 2: f'{year}-06-30', 3: f'{year}-09-30', 4: f'{year}-12-31'}[quarter]
        return key, f'{year} Q{quarter}'
    match = re.match(r'(\d{2})年度', stem)
    if match:
        year = 2000 + int(match.group(1))
        return f'{year}-12-31', f'{year} 年度'
    match = re.match(r'(20\d{2})', stem)
    if match:
        return f'{match.group(1)}-01-01', match.group(1)
    match = re.match(r'(\d{2})(0[1-9]|1[0-2])', stem)
    if match and int(match.group(1)) >= 20:
        year = 2000 + int(match.group(1))
        return f'{year}-{match.group(2)}-01', f'{year}-{match.group(2)}'
    match = re.match(r'(\d{2})', stem)
    if match and 20 <= int(match.group(1)) <= 30:
        year = 2000 + int(match.group(1))
        return f'{year}-12-31', str(year)
    return '2025-04-09', '2025-04-09'


def col_row(ref):
    match = re.match(r'([A-Z]+)(\d+)', ref or '')
    if not match:
        return None, None
    col = 0
    for char in match.group(1):
        col = col * 26 + ord(char) - 64
    return col - 1, int(match.group(2)) - 1


def shared_strings(archive):
    if 'xl/sharedStrings.xml' not in archive.namelist():
        return []
    root = ET.fromstring(archive.read('xl/sharedStrings.xml'))
    return [clean(''.join((node.text or '') for node in item.iter(M + 't'))) for item in root.findall(M + 'si')]


def sheet_names(archive):
    if 'xl/workbook.xml' not in archive.namelist():
        return []
    root = ET.fromstring(archive.read('xl/workbook.xml'))
    return [clean(node.attrib.get('name') or '') for node in root.iter(M + 'sheet')]


HEADER_HINT = re.compile(r'序号|姓名|编号|名称')


def pick_header(occupied, rows):
    """Use a later row as the header only when the first row is a title and the next row looks like fields."""
    first = occupied[0]
    if len(rows.get(first, {})) > 1:
        return first
    for row_index in occupied[1:4]:
        cells = rows.get(row_index, {})
        if len(cells) > 1 and HEADER_HINT.search(''.join(cells.values())):
            return row_index
    return None


def column_count(rows):
    width = 1
    for cells in rows.values():
        if cells:
            width = max(width, max(cells) + 1)
    return min(width, COL_CAP)


def read_sheets(path):
    sheets = []
    cell_count = 0
    with zipfile.ZipFile(path) as archive:
        names = sorted(name for name in archive.namelist() if re.fullmatch(r'xl/worksheets/sheet\d+\.xml', name))
        labels = sheet_names(archive)
        shared = shared_strings(archive)
        for index, name in enumerate(names[:SHEET_CAP]):
            root = ET.fromstring(archive.read(name))
            rows = {}
            for cell in root.iter(M + 'c'):
                cell_count += 1
                col, row = col_row(cell.attrib.get('r'))
                if col is None or col >= COL_CAP:
                    continue
                kind = cell.attrib.get('t')
                value = ''
                node = cell.find(M + 'v')
                if kind == 's' and node is not None and node.text:
                    pointer = int(node.text)
                    value = shared[pointer] if pointer < len(shared) else ''
                elif kind == 'inlineStr':
                    value = clean(''.join((item.text or '') for item in cell.iter(M + 't')))
                elif node is not None and node.text:
                    value = clean(node.text)
                if value:
                    rows.setdefault(row, {})[col] = value[:80]
            occupied = sorted(rows)
            if not occupied:
                continue
            header_at = pick_header(occupied, rows)
            preface = []
            if header_at is None:
                preface.append(' '.join(rows[occupied[0]][col] for col in sorted(rows[occupied[0]])))
                headers = ['分类', '小节', '条目', '材料', '补充1', '补充2', '补充3', '补充4'][:column_count(rows)]
                body_indexes = [row_index for row_index in occupied if row_index > occupied[0]]
            else:
                for row_index in occupied:
                    if row_index >= header_at:
                        break
                    preface.append(' '.join(rows[row_index][col] for col in sorted(rows[row_index])))
                headers = [rows[header_at].get(col, '') for col in range(COL_CAP)]
                while headers and not headers[-1]:
                    headers.pop()
                if not any(headers):
                    continue
                body_indexes = [row_index for row_index in occupied if row_index > header_at]
            body = []
            for row_index in body_indexes[:ROW_CAP]:
                body.append([rows[row_index].get(col, '') for col in range(len(headers))])
            sheet = {
                'name': labels[index] if index < len(labels) and labels[index] else f'表{index + 1}',
                'headers': headers,
                'rows': [row for row in body if any(row)],
                'totalRows': len(body_indexes),
            }
            title = clean(' '.join(preface))
            if title:
                sheet['title'] = title[:160]
            sheets.append(sheet)
    return sheets, cell_count


def image_size(path):
    result = subprocess.check_output(['sips', '-g', 'pixelWidth', '-g', 'pixelHeight', str(path)], text=True)
    width = int(re.search(r'pixelWidth: (\d+)', result).group(1))
    height = int(re.search(r'pixelHeight: (\d+)', result).group(1))
    return width, height


def jpeg_args(source):
    """Keep a tall page readable. -Z would shrink the long edge and turn a portrait page into a thin strip."""
    width, height = image_size(source)
    if width > WIDTH_CAP:
        return ['--resampleWidth', str(WIDTH_CAP)]
    if height > HEIGHT_CAP:
        return ['--resampleHeight', str(HEIGHT_CAP)]
    return []


def preview_images(path, output_dir, memo_id):
    images = []
    with zipfile.ZipFile(path) as archive:
        media = [name for name in archive.namelist() if name.startswith('xl/media/') and not name.endswith('/')]
        folder = output_dir / 'images' / memo_id
        folder.mkdir(parents=True, exist_ok=True)
        for index, name in enumerate(media[:IMAGE_CAP]):
            suffix = Path(name).suffix.lower()
            if suffix not in {'.png', '.jpg', '.jpeg', '.gif', '.tif', '.tiff', '.bmp', '.webp'}:
                continue
            source = folder / f'source{index}{suffix}'
            target = folder / f'page{index}.jpg'
            source.write_bytes(archive.read(name))
            try:
                resample = jpeg_args(source)
            except (subprocess.CalledProcessError, AttributeError, ValueError):
                resample = ['-Z', '1400']
            try:
                subprocess.check_call(
                    ['sips', '-s', 'format', 'jpeg', '-s', 'formatOptions', '75', *resample, str(source), '--out', str(target)],
                    stdout=subprocess.DEVNULL,
                    stderr=subprocess.DEVNULL,
                )
            except subprocess.CalledProcessError:
                continue
            if target.exists():
                import base64
                images.append('data:image/jpeg;base64,' + base64.b64encode(target.read_bytes()).decode())
        return images, len(media)


def search_text(sheets):
    parts = []
    for sheet in sheets:
        parts.extend([sheet['name'], *sheet['headers']])
        for row in sheet['rows'][:80]:
            parts.extend(cell for cell in row if cell)
    return clean(' '.join(parts))[:2500]


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--input', required=True)
    parser.add_argument('--output', required=True)
    args = parser.parse_args()
    source = Path(args.input)
    output = Path(args.output)
    output.mkdir(parents=True, exist_ok=True)
    items = []
    for path in sorted(source.glob('*.xlsx')):
        if path.name.startswith('.'):
            continue
        memo_id = 'memo_' + hashlib.sha1(path.name.encode()).hexdigest()[:12]
        try:
            sheets, cell_count = read_sheets(path)
        except Exception:
            sheets, cell_count = [], 0
        images, image_total = ([], 0)
        if cell_count < 30:
            try:
                images, image_total = preview_images(path, output, memo_id)
            except Exception:
                images, image_total = [], 0
        note = ''
        if not sheets and not images:
            note = '这份表没有读出单元格。'
        elif image_total > len(images) and images:
            note = f'共 {image_total} 张图片，这里显示前 {len(images)} 张。'
        preview = {'type': 'sheets', 'sheets': sheets, 'images': images, 'imageTotal': image_total}
        if note:
            preview['note'] = note
        (output / f'{memo_id}.json').write_text(json.dumps(preview, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
        sort_key, period = when(path.stem)
        excerpt = '、'.join(sheet['name'] for sheet in sheets) if sheets else ('原页预览' if images else note)
        items.append({
            'id': memo_id,
            'title': path.stem,
            'fileName': path.name,
            'period': period,
            'sortKey': sort_key,
            'sizeBytes': path.stat().st_size,
            'excerpt': excerpt[:90],
            'search': search_text(sheets),
            'sourceName': path.name,
        })
        print(f'parsed {memo_id} sheets={len(sheets)} images={len(images)}')
    (output / 'manifest.json').write_text(json.dumps(items, ensure_ascii=False), encoding='utf-8')
    print(f'memos {len(items)}')


if __name__ == '__main__':
    main()
