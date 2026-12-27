'use client'

import TaskNavigation from './TaskNavigation'
import { useCallback, useEffect, useRef, useState } from 'react'

import { AdminButton, AdminPage } from '../../components/ui'
import Pool from './Pool'
import { agendaForDay, unifiedPlanning } from './planningUi'
import PlanningEditor from './PlanningEditor'
import PlanningHistory from './PlanningHistory'
import PrivateWorkList from './PrivateWorkList'
import PlanningImportPanel from './PlanningImportPanel'
import PlanningRoadmap from './PlanningRoadmap'
import PlanningTodoBoard from './PlanningTodoBoard'
import PlanningTree from './PlanningTree'
import TriStateOverview from './TriStateOverview'
import ModelDispatchConsole from '../model-dispatch/ModelDispatchConsole'
import ProjectPortfolioConsole from '../portfolio/PortfolioConsole'
import { PLANNING_TABS, planningRequest } from './planningUi'
import { LoadingState } from '../../../components/loading/LoadingPrimitives'

const EMPTY_SNAPSHOT = {
  directions: [], projects: [], projectCatalog: [], milestones: [], tasks: [],
  events: [], decisions: [], dependencies: [], triState: {}, stats: {},
}

function errorMessage(error) {
  if (error?.code === 'DB_UNAVAILABLE') return '规划数据暂时不可用，请稍后重试。'
  if (error?.code === 'INVALID_WINDOW') return '时间窗口无效，已保留当前页面数据。'
  return error?.message || '加载规划中心时出现问题，请重试。'
}

export default function PlanningCenter({ initialTab = 'overview' }) {
  const [activeTab, setActiveTab] = useState(() => PLANNING_TABS.some((item) => item.id === initialTab) ? initialTab : 'overview')
  const activeGroup = PLANNING_TABS.find((tab) => tab.id === activeTab).group
  const [poolTasks, setPoolTasks] = useState([])
  const poolEditor = useRef(null)
  const acceptTasks = useCallback((tasks, edit) => {
    poolEditor.current = edit
    setPoolTasks(tasks)
  }, [])
  const selectTab = (id) => {
    setActiveTab(id)
    const url = new URL(window.location.href)
    url.searchParams.set('tab', id)
    window.history.replaceState(window.history.state, '', url)
  }
  const [directionId, setDirectionId] = useState('')
  const [snapshot, setSnapshot] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [editor, setEditor] = useState(null)
  const [importPanel, setImportPanel] = useState(false)
  const backgroundRef = useRef(null)

  const reload = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const nextSnapshot = await planningRequest('/api/admin/planning?window=month', {
        cache: 'no-store',
      })
      setSnapshot(nextSnapshot)
    } catch (requestError) {
      setError(requestError)
    } finally {
      setLoading(false)
    }
  }, [])

  const mutate = useCallback(async (path, options) => {
    const result = await planningRequest(path, options)
    await reload()
    return result
  }, [reload])

  useEffect(() => {
    reload()
  }, [reload])

  useEffect(() => {
    const refresh = () => reload()
    window.addEventListener('aran:planning', refresh)
    return () => window.removeEventListener('aran:planning', refresh)
  }, [reload])

  const visibleSnapshot = snapshot || EMPTY_SNAPSHOT
  const combined = unifiedPlanning(visibleSnapshot, poolTasks)
  function editPool(id, target, date) {
    selectTab('pool')
    requestAnimationFrame(() => poolEditor.current?.(id, target, date))
  }
  function editItem(item) {
    if (item.poolId) editPool(item.poolId)
    else openEdit(item)
  }
  function moveItem(item, status) {
    if (!item.poolId) return changeStatus(item, status)
    editPool(item.poolId, { planned: '已准备', doing: '执行中', done: '已完成' }[status])
  }
  function agenda(date) {
    const items = agendaForDay(combined, date)
    return (
      <section className="rounded-2xl border bg-[var(--admin-surface)] p-4">
        <h3 className="text-base font-semibold">当日计划与截止事项 · {items.length}</h3>
        <p className="text-xs text-[var(--admin-muted)]">按北京时间合并模型任务、项目待办和里程碑。下方工作清单保留原有私人记录。</p>
        <button type="button" disabled={!date || !poolEditor.current} className="my-2 rounded-lg border px-3 py-2 text-sm" onClick={() => editPool(null, null, date)}>
          为当天安排模型任务
        </button>
        {items.map(item => (
          <button key={item.id} type="button" className="block w-full border-t py-2 text-left text-sm" onClick={() => editItem(item)}>
            {item.poolId ? '模型任务' : item.entityType === 'milestone' ? '里程碑' : '项目待办'} · {item.title}
          </button>
        ))}
      </section>
    )
  }

  const openCreate = useCallback((entity, context = {}) => {
    const prefix = { direction: '方向', milestone: '里程碑', task: '待办' }[entity]
    window.dispatchEvent(new CustomEvent('aran:start', { detail: { prefix, context } }))
  }, [])

  const openEdit = useCallback((item) => {
    if (!['direction', 'project-profile', 'milestone', 'task'].includes(item.entityType)) return
    setEditor({ mode: 'edit', entity: item.entityType, initialValue: item, context: {} })
  }, [])

  const openLinkProject = useCallback((direction) => {
    setEditor({
      mode: 'create',
      entity: 'project-profile',
      initialValue: {},
      context: { directionId: direction.id },
    })
  }, [])

  const openDependency = useCallback((item) => {
    const fromType = item.entityType === 'task' ? 'task' : 'milestone'
    setEditor({
      mode: 'create',
      entity: 'dependency',
      initialValue: {},
      context: { fromType, fromId: item.id, toType: fromType },
    })
  }, [])

  const saveEditor = useCallback(async (payload) => {
    if (!editor?.entity) return
    if (editor.mode === 'edit') {
      await mutate('/api/admin/planning', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ entity: editor.entity, id: editor.initialValue.id, changes: payload }),
      })
    } else {
      const action = {
        direction: 'create-direction',
        'project-profile': 'upsert-project-profile',
        milestone: 'create-milestone',
        task: 'create-task',
        event: 'create-event',
        decision: 'create-decision',
        dependency: 'create-dependency',
      }[editor.entity]
      await mutate('/api/admin/planning', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, payload }),
      })
    }
    setEditor(null)
  }, [editor, mutate])

  const archiveItem = useCallback(async (item) => {
    const entity = item.entityType
    const changes = entity === 'project-profile'
      ? { planningStatus: 'archived', archivedAt: Date.now() }
      : { status: 'archived', archivedAt: Date.now() }
    try {
      await mutate('/api/admin/planning', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ entity, id: item.id, changes }),
      })
    } catch (archiveError) {
      setError(archiveError)
    }
  }, [mutate])

  const changeStatus = useCallback(async (item, status) => {
    const now = Date.now()
    const changes = { status }
    if ((status === 'active' || status === 'doing') && !item.startAt) changes.startAt = now
    if (status === 'completed' || status === 'done') changes.completedAt = now
    if ((item.status === 'completed' || item.status === 'done') && status !== 'completed' && status !== 'done') changes.completedAt = null
    if (item.entityType === 'task' && item.status === 'blocked' && ['planned', 'doing', 'done'].includes(status)) changes.blockedReason = ''
    try {
      await mutate('/api/admin/planning', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ entity: item.entityType, id: item.id, changes }),
      })
      return true
    } catch (statusError) {
      setError(statusError)
      return false
    }
  }, [mutate])

  const changeDirection = useCallback((nextDirectionId) => {
    setDirectionId(nextDirectionId)
  }, [])

  return (
    <>
      <div ref={backgroundRef} data-planning-modal-background data-planning-focus-fallback tabIndex={-1}>
        <AdminPage
      title="东尼任务池"
      description="按额度安排任务，在执行记录里查台账和日志，在项目规划里管理进度。"
      actions={['pool','portfolio','work'].includes(activeTab) ? null : (
        <>
          <AdminButton type="button" onClick={() => setImportPanel(true)}>
            初始化数据
          </AdminButton>
        </>
      )}
        >
          <div className="flex flex-col gap-4">
        <TaskNavigation activeGroup={activeGroup} selectTab={selectTab} />
        <div role="tablist" aria-label="规划中心视图" className="flex flex-wrap gap-2">
          {PLANNING_TABS.map((tab) => (
            <button
              key={tab.id}
              id={`planning-tab-${tab.id}`}
              hidden={tab.group !== activeGroup}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              aria-controls={`planning-panel-${tab.id}`}
              className={`rounded-full px-3 py-1.5 text-sm transition ${activeTab === tab.id ? 'bg-[var(--admin-ink)] text-[var(--admin-surface)]' : 'border text-[var(--admin-muted)] hover:text-[var(--admin-ink)]'}`}
              onClick={() => selectTab(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {!['pool','portfolio','dispatch'].includes(activeTab) && error ? (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900 dark:border-rose-900/70 dark:bg-rose-950/30 dark:text-rose-100">
            <span>{errorMessage(error)}</span>
            <button type="button" className="rounded-lg border px-3 py-1.5 text-sm font-medium transition hover:bg-rose-100 dark:hover:bg-rose-950/60" onClick={reload}>重试</button>
          </div>
        ) : null}

        {!['pool','portfolio','dispatch'].includes(activeTab) && loading && !snapshot ? <div className="rounded-xl border"><LoadingState label="正在加载规划快照" /></div> : null}
        {!['pool','portfolio','dispatch'].includes(activeTab) && loading && snapshot ? <p className="mb-0 text-xs text-[var(--admin-muted)]">正在更新，保留上次成功加载的数据。</p> : null}
        {!['pool','portfolio','dispatch'].includes(activeTab) && !loading && !snapshot && !error ? <div className="rounded-xl border px-4 py-8 text-sm text-[var(--admin-muted)]">暂无规划数据，可先初始化或快速添加。</div> : null}

        {PLANNING_TABS.map((tab) => (
          <div
            id={`planning-panel-${tab.id}`}
            role="tabpanel"
            aria-labelledby={`planning-tab-${tab.id}`}
            hidden={activeTab !== tab.id}
            key={tab.id}
          >
            {tab.id === 'pool' ? <Pool onTasks={acceptTasks} /> : null}
            {tab.id === 'portfolio' && activeTab === 'portfolio' ? <ProjectPortfolioConsole embedded /> : null}
            {tab.id === 'work' && activeTab === 'work' ? <PrivateWorkList renderAgenda={agenda} /> : null}
            {tab.id === 'todo' && activeTab === 'todo' ? (
              <PlanningTodoBoard
                snapshot={combined}
                onEdit={editItem}
                onStatusChange={moveItem}
              />
            ) : null}
            {tab.id === 'overview' && snapshot ? (
              <TriStateOverview
                snapshot={visibleSnapshot}
                directionId={directionId}
                onDirectionChange={changeDirection}
                onEdit={openEdit}
                onCreate={openCreate}
                onStatusChange={changeStatus}
              />
            ) : null}
            {tab.id === 'roadmap' && snapshot ? <PlanningRoadmap snapshot={visibleSnapshot} onEdit={openEdit} /> : null}
            {tab.id === 'tree' && snapshot ? (
              <PlanningTree
                snapshot={visibleSnapshot}
                onEdit={openEdit}
                onArchive={archiveItem}
                onCreate={openCreate}
                onLinkProject={openLinkProject}
                onCreateDependency={openDependency}
              />
            ) : null}
            {tab.id === 'history' && snapshot ? <PlanningHistory snapshot={visibleSnapshot} /> : null}
            {tab.id === 'dispatch' && activeTab === 'dispatch' ? <ModelDispatchConsole embedded /> : null}
          </div>
        ))}
          </div>
        </AdminPage>
      </div>

      {importPanel ? (
        <PlanningImportPanel
          backgroundRef={backgroundRef}
          onApplied={reload}
          onClose={() => setImportPanel(false)}
        />
      ) : null}

      {editor?.entity ? (
        <PlanningEditor
          key={`${editor.mode}:${editor.entity}:${editor.initialValue?.id || 'new'}`}
          mode={editor.mode}
          entity={editor.entity}
          initialValue={editor.initialValue}
          context={editor.context}
          snapshot={visibleSnapshot}
          backgroundRef={backgroundRef}
          onSave={saveEditor}
          onClose={() => setEditor(null)}
          onOpenTree={() => {
            selectTab('tree')
          }}
        />
      ) : null}
    </>
  )
}
