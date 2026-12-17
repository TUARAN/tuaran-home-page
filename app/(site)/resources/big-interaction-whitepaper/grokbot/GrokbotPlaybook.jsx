'use client'

import { useMemo, useState } from 'react'

import {
  grokbotBatchPhases,
  grokbotExperimentRecords,
  grokbotFollowFriendSignals,
  grokbotGrayRules,
  grokbotLayers,
  grokbotPostTypeSlots,
  grokbotQualityChecks,
  grokbotRetainRules,
  grokbotUnfollowRules,
} from '../../../../../lib/interaction/grokbotPlaybook.js'
import {
  buildGrokbotFollowFriendPrompt,
  buildGrokbotFollowingPrompt,
  buildGrokbotPostPrompt,
  friendSelectionFromSet,
  friendSelectionSetFromGroups,
  GROKBOT_DEFAULT_FRIEND_SELECTION,
  GROKBOT_DEFAULT_SELECTION,
  grokbotFriendSelectionKey,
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

const CATEGORY_FOLLOW = 'follow'
const CATEGORY_POST = 'post'
const CATEGORY_BOT_CODE = 'bot-code'

function experimentFieldsFor(record) {
  return experimentFieldMeta.filter(({ key }) => record[key] != null && record[key] !== '')
}

function useUnfollowSelection(initial = GROKBOT_DEFAULT_SELECTION) {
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

function useFriendSelection(initial = GROKBOT_DEFAULT_FRIEND_SELECTION) {
  const [set, setSet] = useState(() => friendSelectionSetFromGroups(initial))
  function toggle(id) {
    const key = grokbotFriendSelectionKey(id)
    setSet((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }
  function resetDefaults() {
    setSet(friendSelectionSetFromGroups(GROKBOT_DEFAULT_FRIEND_SELECTION))
  }
  const selection = useMemo(() => friendSelectionFromSet(set), [set])
  const isOn = (id) => set.has(grokbotFriendSelectionKey(id))
  return { selection, toggle, resetDefaults, isOn }
}

function GeneratedCommandPanel({ prompt, onReset, kicker, title, lead }) {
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
      <p className={styles.commandKicker}>{kicker}</p>
      <h2 id="grokbot-command-title">{title}</h2>
      {lead ? <p className={styles.commandLead}>{lead}</p> : null}
      <div className={styles.promptBox}>
        <pre className={styles.promptPreview}>{prompt}</pre>
        <div className={styles.commandActions}>
          <button type="button" className={styles.copyBtn} onClick={copy}>
            {copied ? '已复制' : '复制指令'}
          </button>
          {onReset ? (
            <button type="button" className={styles.resetBtn} onClick={onReset}>
              恢复默认勾选
            </button>
          ) : null}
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
  singleGroup,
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
            const on = singleGroup ? isOn(id) : isOn(group, id)
            return (
              <tr key={id} className={on ? '' : styles.rowOff}>
                <td>
                  <label className={styles.checkCell}>
                    <input
                      type="checkbox"
                      checked={on}
                      onChange={() => (singleGroup ? onToggle(id) : onToggle(group, id))}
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

function FollowCategoryPanel() {
  const { selection, toggle, resetDefaults, isOn } = useFriendSelection()
  const [listLimit, setListLimit] = useState(30)
  const [exclude, setExclude] = useState('')

  const prompt = useMemo(
    () => buildGrokbotFollowFriendPrompt({ selection, listLimit, exclude }),
    [selection, listLimit, exclude],
  )

  function handleReset() {
    resetDefaults()
    setListLimit(30)
    setExclude('')
  }

  return (
    <>
      <section className={styles.section} aria-labelledby="grokbot-follow-main">
        <h2 id="grokbot-follow-main">关注类 · 现行主路径</h2>
        <p className={styles.lead}>
          找出更可能回关、愿意交朋友的账号，输出清单供站长<strong>自己回关</strong>。Grokbot 只筛名单，不代关注。
        </p>

        <div className={styles.syncShell}>
          <div className={styles.syncLeft}>
            <h3 className={styles.syncHeading}>勾选入选信号与参数</h3>
            <div className={styles.optionsBar}>
              <label>
                清单上限
                <input
                  type="number"
                  min={1}
                  max={200}
                  value={listLimit}
                  onChange={(e) => setListLimit(Number(e.target.value) || 30)}
                />
              </label>
              <label className={styles.whitelistField}>
                排除账号（空格或逗号分隔 @）
                <input
                  type="text"
                  value={exclude}
                  placeholder="例如 @已处理"
                  onChange={(e) => setExclude(e.target.value)}
                />
              </label>
            </div>

            <SelectableTable
              singleGroup
              caption="入选信号（FF）· 勾选写入右侧指令"
              isOn={isOn}
              onToggle={toggle}
              columns={[
                { key: 'id', label: '编号', render: (r) => <code>{r.id}</code> },
                { key: 'signal', label: '信号', render: (r) => r.signal },
                { key: 'threshold', label: '阈值', render: (r) => r.threshold },
              ]}
              rows={grokbotFollowFriendSignals}
              getKey={(r) => r.id}
            />
          </div>

          <div className={styles.syncRight}>
            <GeneratedCommandPanel
              prompt={prompt}
              onReset={handleReset}
              kicker="生成指令"
              title="勾选左侧信号后，右侧指令实时更新；复制整段交给 Grokbot 筛清单"
              lead="仅出名单，不执行关注或取关；确认前不代发帖。"
            />
          </div>
        </div>
      </section>

      <FollowArchivePanel />
    </>
  )
}

function UnfollowArchiveGenerator() {
  const { selection, toggle, resetDefaults, isOn } = useUnfollowSelection()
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
    <div className={styles.syncShell}>
      <div className={styles.syncLeft}>
        <h3 className={styles.syncHeading}>勾选规则与参数</h3>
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
          <h4 id="grokbot-unfollow-sync">取关规则（UF）</h4>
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
          <h4 id="grokbot-retain-sync">保留规则（RT）</h4>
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
          <h4 id="grokbot-gray-sync">灰区（GZ）</h4>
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
          <h4 id="grokbot-qc-sync">质检（QC）</h4>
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
        <GeneratedCommandPanel
          prompt={prompt}
          onReset={handleReset}
          kicker="归档 · 取关指令"
          title="连续执行 following 取关（历史主路径，非现行推荐）"
          lead="仅处理 following、不动 followers；确认前不代发帖。默认 UF-01 口径为快照下「没回关就取关」。"
        />
      </div>
    </div>
  )
}

function FollowArchivePanel() {
  return (
    <details className={styles.archiveBlock}>
      <summary className={styles.archiveSummary}>
        <span className={styles.archiveTitle}>关注类 · 归档</span>
        <span className={styles.archiveLine}>取关实验汇总与 UF/RT 取关指令生成器（非现行主路径）</span>
      </summary>

      <div className={styles.archiveBody}>
        <section className={styles.experiment} aria-labelledby="grokbot-experiment-title">
          <h3 id="grokbot-experiment-title">实验记录</h3>
          <p className={styles.experimentLead}>
            下方为 Grokbot 在 following 上的连续取关实验汇总（含 2026-11-25～12-03 与 2026-12-04）；不含账号明细。点击标题展开。
          </p>
          <div className={styles.experimentList}>
            {grokbotExperimentRecords.map((record) => (
              <ExperimentRecordItem key={record.id} record={record} />
            ))}
          </div>
        </section>

        <section className={styles.section} aria-labelledby="grokbot-unfollow-archive">
          <h3 id="grokbot-unfollow-archive">following 取关指令生成器（归档）</h3>
          <p className={styles.lead}>
            历史「没回关就取关」治理路径；打开页面时不再作为主推。需要时展开使用。
          </p>
          <UnfollowArchiveGenerator />
        </section>

        <details className={styles.nestedArchive}>
          <summary>规则详表与批次流程（参阅）</summary>
          <section className={styles.compactSection} aria-labelledby="grokbot-layers">
            <h4 id="grokbot-layers">策略层级（L0–L4）</h4>
            <StaticTable
              caption="五层策略与交付物"
              columns={[
                { key: 'level', label: '层级', render: (r) => <code>{r.level}</code> },
                { key: 'name', label: '名称', render: (r) => r.name },
                { key: 'scope', label: '范围', render: (r) => r.scope },
                { key: 'deliverable', label: '交付物', render: (r) => r.deliverable },
              ]}
              rows={grokbotLayers}
              getKey={(r) => r.level}
            />
          </section>
          <section className={styles.compactSection} aria-labelledby="grokbot-batch">
            <h4 id="grokbot-batch">批次流程（P1–P6）</h4>
            <StaticTable
              caption="执行阶段与人机分工"
              columns={[
                { key: 'phase', label: '阶段', render: (r) => <code>{r.phase}</code> },
                { key: 'step', label: '步骤', render: (r) => r.step },
                { key: 'grokbot', label: 'Grokbot', render: (r) => r.grokbot },
                { key: 'human', label: '人工', render: (r) => r.human },
              ]}
              rows={grokbotBatchPhases}
              getKey={(r) => r.phase}
            />
          </section>
        </details>
      </div>
    </details>
  )
}

function PostCategoryPanel() {
  const activeSlots = grokbotPostTypeSlots.filter((s) => s.status === 'active')
  const placeholderSlots = grokbotPostTypeSlots.filter((s) => s.status === 'placeholder')
  const [postTypeId, setPostTypeId] = useState(activeSlots[0]?.id || 'elon-watch')
  const [channel, setChannel] = useState('掘金沸点')
  const [paraphraseDraft, setParaphraseDraft] = useState('')

  const selected = grokbotPostTypeSlots.find((s) => s.id === postTypeId)

  const prompt = useMemo(
    () => buildGrokbotPostPrompt({ postTypeId, paraphraseDraft, channel }),
    [postTypeId, paraphraseDraft, channel],
  )

  function selectType(id) {
    setPostTypeId(id)
    const slot = grokbotPostTypeSlots.find((s) => s.id === id)
    if (slot?.channels?.[0]) setChannel(slot.channels[0])
    setParaphraseDraft('')
  }

  return (
    <>
      <section className={styles.section} aria-labelledby="grokbot-post-slots">
        <h2 id="grokbot-post-slots">发帖类 · 类型槽</h2>
        <p className={styles.lead}>
          可扩展的发帖实验：Grokbot 整理观察与草稿，站长确认后在分发任务台领取发布；确认前不代发。
        </p>

        <div className={styles.postGrid}>
          {activeSlots.map((slot) => (
            <button
              key={slot.id}
              type="button"
              className={`${styles.postCard} ${styles.postCardActive} ${postTypeId === slot.id ? styles.postCardSelected : ''}`}
              onClick={() => selectType(slot.id)}
              aria-pressed={postTypeId === slot.id}
            >
              <span className={styles.postCardBadge}>现行实验</span>
              <span className={styles.postCardTitle}>{slot.title}</span>
              <span className={styles.postCardSummary}>{slot.summary}</span>
            </button>
          ))}
          {placeholderSlots.map((slot) => (
            <div
              key={slot.id}
              className={`${styles.postCard} ${styles.postCardPlaceholder}`}
              aria-disabled="true"
            >
              <span className={styles.postCardBadge}>预留</span>
              <span className={styles.postCardTitle}>{slot.title}</span>
              <span className={styles.postCardSummary}>{slot.summary}</span>
            </div>
          ))}
        </div>
      </section>

      {selected?.status === 'active' ? (
        <section className={styles.section} aria-labelledby="grokbot-post-active">
          <h2 id="grokbot-post-active">{selected.title}</h2>
          <p className={styles.lead}>{selected.distributionNote}</p>

          <StaticTable
            caption="观察节奏（Asia/Shanghai）"
            columns={[
              { key: 'slot', label: '时段', render: (r) => r.slot },
              { key: 'focus', label: '侧重', render: (r) => r.focus },
            ]}
            rows={selected.schedule || []}
            getKey={(r) => r.slot}
          />

          <div className={styles.postForm}>
            <label>
              本稿侧重渠道
              <select value={channel} onChange={(e) => setChannel(e.target.value)}>
                {(selected.channels || []).map((name) => (
                  <option key={name} value={name}>{name}</option>
                ))}
              </select>
            </label>
            <label className={styles.paraphraseField}>
              转述要点预填（可选，会写入右侧指令）
              <textarea
                value={paraphraseDraft}
                rows={4}
                placeholder={selected.paraphraseHint}
                onChange={(e) => setParaphraseDraft(e.target.value)}
              />
            </label>
          </div>

          <div className={styles.syncShell}>
            <div className={styles.syncLeft}>
              <h3 className={styles.syncHeading}>渠道与预填</h3>
              <p className={styles.compactLead}>
                左侧选渠道、写转述要点；右侧生成给 Grokbot 的观察与发帖类指令。发布动作在站长确认后走分发任务台。
              </p>
              <ul className={styles.channelList}>
                {(selected.channels || []).map((name) => (
                  <li key={name}>{name}</li>
                ))}
              </ul>
            </div>
            <div className={styles.syncRight}>
              <GeneratedCommandPanel
                prompt={prompt}
                kicker="生成指令"
                title="复制整段交给 Grokbot；确认前不代发，也不在页上填写任务令牌"
                lead={selected.paraphraseHint}
              />
            </div>
          </div>
        </section>
      ) : null}
    </>
  )
}

function BotCodePanel({ sections }) {
  const list = sections?.length ? sections : []
  const [sectionId, setSectionId] = useState(list[0]?.id || 'legislative')
  const active = list.find((s) => s.id === sectionId) || list[0]

  if (!list.length) {
    return (
      <section className={styles.section} aria-labelledby="grokbot-bot-code-missing">
        <h2 id="grokbot-bot-code-missing">Bot法典</h2>
        <p className={styles.lead}>立法、司法、执法记录暂未加载。</p>
      </section>
    )
  }

  return (
    <section className={styles.section} aria-labelledby="grokbot-bot-code-main">
      <h2 id="grokbot-bot-code-main">Bot法典</h2>
      <p className={styles.lead}>
        立法记各 bot 实例状态，司法记判定，执法记规则。以下为截至 2026-12-17 的原文记录，未改写条文。
      </p>

      <nav className={styles.botCodeNav} aria-label="Bot法典分卷">
        {list.map((section) => (
          <button
            key={section.id}
            type="button"
            role="tab"
            className={
              section.id === active?.id ? styles.categoryTabActive : styles.categoryTab
            }
            aria-selected={section.id === active?.id}
            onClick={() => setSectionId(section.id)}
          >
            {section.label}
          </button>
        ))}
      </nav>

      {active ? (
        <article
          key={active.id}
          className={`prose-tuaran ${styles.botCodeArticle}`}
          aria-label={`${active.label}记录`}
          dangerouslySetInnerHTML={{ __html: active.html }}
        />
      ) : null}
    </section>
  )
}

function Endorsements() {
  return (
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
  )
}

export default function GrokbotPlaybook({ botCodeSections = [] }) {
  const [category, setCategory] = useState(CATEGORY_FOLLOW)

  return (
    <>
      <nav className={styles.categoryNav} aria-label="秘籍大类">
        <button
          type="button"
          role="tab"
          className={category === CATEGORY_FOLLOW ? styles.categoryTabActive : styles.categoryTab}
          aria-selected={category === CATEGORY_FOLLOW}
          onClick={() => setCategory(CATEGORY_FOLLOW)}
        >
          关注类
        </button>
        <button
          type="button"
          role="tab"
          className={category === CATEGORY_POST ? styles.categoryTabActive : styles.categoryTab}
          aria-selected={category === CATEGORY_POST}
          onClick={() => setCategory(CATEGORY_POST)}
        >
          发帖类
        </button>
        <button
          type="button"
          role="tab"
          className={category === CATEGORY_BOT_CODE ? styles.categoryTabActive : styles.categoryTab}
          aria-selected={category === CATEGORY_BOT_CODE}
          onClick={() => setCategory(CATEGORY_BOT_CODE)}
        >
          Bot法典
        </button>
      </nav>

      {category === CATEGORY_FOLLOW ? <FollowCategoryPanel key="follow" /> : null}
      {category === CATEGORY_POST ? <PostCategoryPanel key="post" /> : null}
      {category === CATEGORY_BOT_CODE ? (
        <BotCodePanel key="bot-code" sections={botCodeSections} />
      ) : null}

      <Endorsements />
    </>
  )
}