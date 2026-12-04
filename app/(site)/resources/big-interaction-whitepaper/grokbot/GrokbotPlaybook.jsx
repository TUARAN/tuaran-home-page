'use client'

import { useMemo, useState } from 'react'

import {
  grokbotBatchPhases,
  grokbotExperimentRecords,
  grokbotGrayRules,
  grokbotLayers,
  grokbotQualityChecks,
  grokbotRetainRules,
  grokbotUnfollowRules,
} from '../../../../../lib/interaction/grokbotPlaybook.js'
import {
  buildGrokbotFollowingPrompt,
  GROKBOT_DEFAULT_SELECTION,
  grokbotSelectionKey,
  selectionFromSet,
  selectionSetFromGroups,
} from '../../../../../lib/interaction/grokbotPromptBuilder.js'
import styles from './grokbot.module.css'

const endorsements = [
  {
    who: 'CZ（@cz_binance）原帖',
    text: 'Used Grok Bot to clean up inactive and abusive accounts I follow. Ask it to keep constructive criticism. Not sure how well it worked. "AI did it." 🤷‍♂️ 🤣',
    href: 'https://x.com/cz_binance/status/2124698685116383430',
  },
  {
    who: '马斯克（@elonmusk）在该帖下回复',
    text: 'Cool',
    href: 'https://x.com/elonmusk/status/2124733560947138910',
  },
  {
    who: 'CZ 随后回复马斯克',
    text: 'Worked well so far.',
    href: 'https://x.com/cz_binance/status/2124744559343317455',
  },
]

const experimentFieldMeta = [
  { key: 'theme', label: '主题' },
  { key: 'account', label: '账号' },
  { key: 'window', label: '时间' },
  { key: 'snapshot', label: '快照' },
  { key: 'results', label: '结果' },
  { key: 'skipReasons', label: '跳过原因' },
  { key: 'scope', label: '范围' },
  { key: 'publicFollowing', label: '公开关注' },
  { key: 'followers', label: '粉丝' },
  { key: 'cadence', label: '节奏' },
  { key: 'byDay', label: '按日（批次 / 成功 / 跳过）' },
  { key: 'byBatch', label: '按批（成功 / 跳过）' },
  { key: 'status', label: '状态' },
]

function experimentFieldsFor(record) {
  return experimentFieldMeta.filter(({ key }) => record[key] != null && record[key] !== '')
}

function useRuleSelection(initial = GROKBOT_DEFAULT_SELECTION) {
  const [set, setSet] = useState(() => selectionSetFromGroups(initial))
  function toggle(group, id) {
    const key = grokbotSelectionKey(group, id)
    setSet((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }
  function resetDefaults() {
    setSet(selectionSetFromGroups(GROKBOT_DEFAULT_SELECTION))
  }
  const selection = useMemo(() => selectionFromSet(set), [set])
  const isOn = (group, id) => set.has(grokbotSelectionKey(group, id))
  return { selection, toggle, resetDefaults, isOn }
}

function ExperimentRecordItem({ record }) {
  const fields = experimentFieldsFor(record)
  return (
    <details className={styles.experimentItem}>
      <summary className={styles.experimentSummary}>
        <span className={styles.experimentSummaryTitle}>{record.title}</span>
        <span className={styles.experimentSummaryLine}>{record.summary}</span>
      </summary>
      <dl className={styles.experimentDl}>
        {fields.map(({ key, label }) => (
          <div key={key} className={styles.experimentRow}>
            <dt>{label}</dt>
            <dd>{record[key]}</dd>
          </div>
        ))}
      </dl>
    </details>
  )
}

function ExperimentRecord() {
  return (
    <section className={styles.experiment} aria-labelledby="grokbot-experiment-title">
      <h2 id="grokbot-experiment-title">实验记录</h2>
      <p className={styles.experimentLead}>
        下方为 Grokbot 在 following 上的连续执行汇总（含 2026-11-25～12-03 与 2026-12-04）；不含账号明细与实现细节。点击标题或一行摘要展开全文。
      </p>
      <div className={styles.experimentList}>
        {grokbotExperimentRecords.map((record) => (
          <ExperimentRecordItem key={record.id} record={record} />
        ))}
      </div>
    </section>
  )
}

function GeneratedCommandPanel({ prompt, onReset }) {
  const [copied, setCopied] = useState(false)
  async function copy() {
    try {
      await navigator.clipboard.writeText(prompt)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }
  return (
    <div className={styles.commandPanel} aria-labelledby="grokbot-command-title">
      <p className={styles.commandKicker}>生成指令</p>
      <h2 id="grokbot-command-title">勾选左侧规则后，右侧指令实时更新；复制整段交给 Grokbot 连续执行</h2>
      <p className={styles.commandLead}>
        仅处理 following、不动 followers；确认前不代发帖；不擅自扩大范围。默认勾选常用 UF / RT / GZ / QC。
      </p>
      <div className={styles.promptBox}>
        <pre className={styles.promptPreview}>{prompt}</pre>
        <div className={styles.commandActions}>
          <button type="button" className={styles.copyBtn} onClick={copy}>
            {copied ? '已复制' : '复制指令'}
          </button>
          <button type="button" className={styles.resetBtn} onClick={onReset}>
            恢复默认勾选
          </button>
        </div>
      </div>
    </div>
  )
}

function SelectableTable({
  caption,
  group,
  columns,
  rows,
  getKey,
  isOn,
  onToggle,
}) {
  return (
    <div className={styles.tableWrap}>
      <table className={styles.matrix}>
        <caption className={styles.caption}>{caption}</caption>
        <thead>
          <tr>
            <th scope="col">选用</th>
            {columns.map((col) => (
              <th key={col.key} scope="col">{col.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const id = getKey(row)
            const on = isOn(group, id)
            return (
              <tr key={id} className={on ? '' : styles.rowOff}>
                <td>
                  <label className={styles.checkCell}>
                    <input
                      type="checkbox"
                      checked={on}
                      onChange={() => onToggle(group, id)}
                      aria-label={`${id} ${row.signal || row.cue || row.item || row.step || row.name}`}
                    />
                    <span className={styles.srOnly}>{id}</span>
                  </label>
                </td>
                {columns.map((col) => (
                  <td key={col.key}>{col.render(row)}</td>
                ))}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function StaticTable({ caption, columns, rows, getKey }) {
  return (
    <div className={styles.tableWrap}>
      <table className={styles.matrix}>
        <caption className={styles.caption}>{caption}</caption>
        <thead>
          <tr>
            {columns.map((col) => (
              <th key={col.key} scope="col">{col.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={getKey(row)}>
              {columns.map((col) => (
                <td key={col.key}>{col.render(row)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default function GrokbotPlaybook() {
  const { selection, toggle, resetDefaults, isOn } = useRuleSelection()
  const [batchLimit, setBatchLimit] = useState(50)
  const [whitelist, setWhitelist] = useState('')

  const prompt = useMemo(
    () => buildGrokbotFollowingPrompt({ selection, batchLimit, whitelist, listOnly: false }),
    [selection, batchLimit, whitelist],
  )

  function handleReset() {
    resetDefaults()
    setBatchLimit(50)
    setWhitelist('')
  }

  return (
    <>
      <ExperimentRecord />

      <section className={styles.syncShell} aria-label="规则勾选与生成指令">
        <div className={styles.syncLeft}>
          <h2 className={styles.syncHeading}>勾选规则与参数</h2>
          <div className={styles.optionsBar}>
            <label>
              单批取关上限
              <input
                type="number"
                min={1}
                max={500}
                value={batchLimit}
                onChange={(e) => setBatchLimit(Number(e.target.value) || 50)}
              />
            </label>
            <label className={styles.whitelistField}>
              白名单（空格或逗号分隔 @）
              <input
                type="text"
                value={whitelist}
                placeholder="例如 @合作方 @同事"
                onChange={(e) => setWhitelist(e.target.value)}
              />
            </label>
          </div>

          <section className={styles.compactSection} aria-labelledby="grokbot-unfollow-sync">
            <h3 id="grokbot-unfollow-sync">取关规则（UF）</h3>
            <p className={styles.compactLead}>保留规则优先；UF-01 本轮口径为「没回关就取关」（快照锁定候选）。</p>
            <SelectableTable
              group="uf"
              caption="取关规则 · 勾选写入右侧指令"
              isOn={isOn}
              onToggle={toggle}
              columns={[
                { key: 'id', label: '编号', render: (r) => <code>{r.id}</code> },
                { key: 'signal', label: '信号', render: (r) => r.signal },
                { key: 'threshold', label: '阈值', render: (r) => r.threshold },
              ]}
              rows={grokbotUnfollowRules}
              getKey={(r) => r.id}
            />
          </section>

          <section className={styles.compactSection} aria-labelledby="grokbot-retain-sync">
            <h3 id="grokbot-retain-sync">保留规则（RT）</h3>
            <SelectableTable
              group="rt"
              caption="保留规则 · 勾选写入右侧指令"
              isOn={isOn}
              onToggle={toggle}
              columns={[
                { key: 'id', label: '编号', render: (r) => <code>{r.id}</code> },
                { key: 'signal', label: '信号', render: (r) => r.signal },
                { key: 'threshold', label: '阈值', render: (r) => r.threshold },
              ]}
              rows={grokbotRetainRules}
              getKey={(r) => r.id}
            />
          </section>

          <section className={styles.compactSection} aria-labelledby="grokbot-gray-sync">
            <h3 id="grokbot-gray-sync">灰区（GZ）</h3>
            <SelectableTable
              group="gz"
              caption="灰区 · 勾选写入右侧指令"
              isOn={isOn}
              onToggle={toggle}
              columns={[
                { key: 'id', label: '编号', render: (r) => <code>{r.id}</code> },
                { key: 'cue', label: '场景', render: (r) => r.cue },
                { key: 'resolution', label: '处理', render: (r) => r.resolution },
              ]}
              rows={grokbotGrayRules}
              getKey={(r) => r.id}
            />
          </section>

          <section className={styles.compactSection} aria-labelledby="grokbot-qc-sync">
            <h3 id="grokbot-qc-sync">质检（QC）</h3>
            <SelectableTable
              group="qc"
              caption="质检项 · 勾选写入右侧指令"
              isOn={isOn}
              onToggle={toggle}
              columns={[
                { key: 'id', label: '编号', render: (r) => <code>{r.id}</code> },
                { key: 'item', label: '项', render: (r) => r.item },
                { key: 'pass', label: '通过标准', render: (r) => r.pass },
              ]}
              rows={grokbotQualityChecks}
              getKey={(r) => r.id}
            />
          </section>
        </div>

        <div className={styles.syncRight}>
          <GeneratedCommandPanel prompt={prompt} onReset={handleReset} />
        </div>
      </section>

      <section className={styles.section} aria-labelledby="grokbot-layers">
        <h2 id="grokbot-layers">策略层级（L0–L4）</h2>
        <p className={styles.lead}>
          自上而下：先划红线，再写目标与规则族，按规则连续批次执行，最后质检闭环。左侧勾选会写入同步区指令。
        </p>
        <StaticTable
          caption="五层策略与交付物"
          columns={[
            { key: 'level', label: '层级', render: (r) => <code>{r.level}</code> },
            { key: 'name', label: '名称', render: (r) => r.name },
            { key: 'scope', label: '范围', render: (r) => r.scope },
            { key: 'deliverable', label: '交付物', render: (r) => r.deliverable },
            { key: 'gate', label: '门禁', render: (r) => r.gate },
          ]}
          rows={grokbotLayers}
          getKey={(r) => r.level}
        />
      </section>

      <section className={styles.section} aria-labelledby="grokbot-unfollow">
        <h2 id="grokbot-unfollow">取关规则详表（UF）</h2>
        <p className={styles.lead}>硬取关须在保留规则未命中时执行；证据不足或当时已回关则跳过。</p>
        <StaticTable
          caption="取关规则完整矩阵"
          columns={[
            { key: 'id', label: '编号', render: (r) => <code>{r.id}</code> },
            { key: 'tier', label: '强度', render: (r) => r.tier },
            { key: 'signal', label: '信号', render: (r) => r.signal },
            { key: 'threshold', label: '阈值', render: (r) => r.threshold },
            { key: 'action', label: '动作', render: (r) => r.action },
            { key: 'exception', label: '例外', render: (r) => r.exception },
          ]}
          rows={grokbotUnfollowRules}
          getKey={(r) => r.id}
        />
      </section>

      <section className={styles.section} aria-labelledby="grokbot-retain">
        <h2 id="grokbot-retain">保留规则详表（RT）</h2>
        <StaticTable
          caption="保留规则完整矩阵"
          columns={[
            { key: 'id', label: '编号', render: (r) => <code>{r.id}</code> },
            { key: 'tier', label: '强度', render: (r) => r.tier },
            { key: 'signal', label: '信号', render: (r) => r.signal },
            { key: 'threshold', label: '阈值', render: (r) => r.threshold },
            { key: 'action', label: '动作', render: (r) => r.action },
          ]}
          rows={grokbotRetainRules}
          getKey={(r) => r.id}
        />
      </section>

      <section className={styles.section} aria-labelledby="grokbot-batch">
        <h2 id="grokbot-batch">批次流程（P1–P6）</h2>
        <p className={styles.lead}>在规则书面化后按批连续执行，不再「先出整张候选表、逐批签字后再取关」。</p>
        <StaticTable
          caption="执行阶段与人机分工"
          columns={[
            { key: 'phase', label: '阶段', render: (r) => <code>{r.phase}</code> },
            { key: 'step', label: '步骤', render: (r) => r.step },
            { key: 'grokbot', label: 'Grokbot', render: (r) => r.grokbot },
            { key: 'human', label: '人工', render: (r) => r.human },
            { key: 'output', label: '产出', render: (r) => r.output },
          ]}
          rows={grokbotBatchPhases}
          getKey={(r) => r.phase}
        />
      </section>

      <section className={styles.section} aria-labelledby="grokbot-endorsements">
        <h2 id="grokbot-endorsements">公开背书</h2>
        <ul className={styles.quotes}>
          {endorsements.map((item) => (
            <li key={item.href} className={styles.quote}>
              <blockquote cite={item.href}>{item.text}</blockquote>
              <p className={styles.quoteMeta}>
                {item.who} · <a href={item.href} target="_blank" rel="noopener noreferrer">查看原帖</a>
              </p>
            </li>
          ))}
        </ul>
      </section>
    </>
  )
}