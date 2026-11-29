/**
 * 年中年终总结全文：从掘金原文抓取的 Markdown，图片已本地化到 public/images/articles/<id>/。
 */
import a7589534625260273700 from '../../../../content/articles/juejin-7589534625260273700.json'
import a7539938717805838382 from '../../../../content/articles/juejin-7539938717805838382.json'
import a7507908812599296035 from '../../../../content/articles/juejin-7507908812599296035.json'
import a7472784973688111104 from '../../../../content/articles/juejin-7472784973688111104.json'
import a7394279685969199139 from '../../../../content/articles/juejin-7394279685969199139.json'
import a7310549035965825078 from '../../../../content/articles/juejin-7310549035965825078.json'
import a7258445326914076733 from '../../../../content/articles/juejin-7258445326914076733.json'
import a7182022691652632635 from '../../../../content/articles/juejin-7182022691652632635.json'
import a7111094782675386376 from '../../../../content/articles/juejin-7111094782675386376.json'
import a7040955940606050317 from '../../../../content/articles/juejin-7040955940606050317.json'
import a7025056082535907335 from '../../../../content/articles/juejin-7025056082535907335.json'
import a7023189386950868999 from '../../../../content/articles/juejin-7023189386950868999.json'
import a7004599447795548191 from '../../../../content/articles/juejin-7004599447795548191.json'
import a6976906504305967117 from '../../../../content/articles/juejin-6976906504305967117.json'
import a6903378203348795406 from '../../../../content/articles/juejin-6903378203348795406.json'
import a6854573215151292430 from '../../../../content/articles/juejin-6854573215151292430.json'

const SOURCES = {
  '7589534625260273700': a7589534625260273700,
  '7539938717805838382': a7539938717805838382,
  '7507908812599296035': a7507908812599296035,
  '7472784973688111104': a7472784973688111104,
  '7394279685969199139': a7394279685969199139,
  '7310549035965825078': a7310549035965825078,
  '7258445326914076733': a7258445326914076733,
  '7182022691652632635': a7182022691652632635,
  '7111094782675386376': a7111094782675386376,
  '7040955940606050317': a7040955940606050317,
  '7025056082535907335': a7025056082535907335,
  '7023189386950868999': a7023189386950868999,
  '7004599447795548191': a7004599447795548191,
  '6976906504305967117': a6976906504305967117,
  '6903378203348795406': a6903378203348795406,
  '6854573215151292430': a6854573215151292430,
}

const COLLECTION_POST_RE = /https?:\/\/juejin\.cn\/post\/(\d+)/g

/** 集内互链改为站内地址，其余外链保持原样。 */
function localizeCollectionLinks(markdown) {
  return markdown.replace(COLLECTION_POST_RE, (match, id) => (SOURCES[id] ? `/articles/year-summary/${id}` : match))
}

export function getYearSummaryMarkdown(id) {
  const source = SOURCES[id]
  if (!source) return null
  return localizeCollectionLinks(source.markdown)
}
