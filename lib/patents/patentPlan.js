// 未申报是业务状态，不能用发明人是否为空判断。
export function isPatentPlan(record) {
  return record.scope === 'mine' && record.status?.includes('未申报')
}

// 备注里「技术问题」行是一句话摘要，「技术大纲」之后是正文；旧记录用「问题」作行首。
export function readPatentPlan(record) {
  const notes = (record.notes || '').replace(/\r\n/g, '\n')
  const problem = notes.match(/^(?:技术)?问题[　 ：:]+(.+)$/m)
  const outline = notes.match(/^技术大纲[　 ：:]*\n([\s\S]+)/m)
  return {
    problem: problem?.[1] || '',
    outline: outline?.[1].trim() || notes,
    version: record.tags?.find((tag) => /^v\d+(\.\d+)*$/i.test(tag)) || '',
  }
}
