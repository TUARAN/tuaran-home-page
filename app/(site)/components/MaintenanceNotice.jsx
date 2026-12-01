import { MAINTENANCE_NOTICE } from '../../../lib/content/maintenanceContent'

// 下架占位：URL 仍可打开，但只显示「信息维护更新中」，不透出任何被下架内容。
export default function MaintenanceNotice({ notice = MAINTENANCE_NOTICE }) {
  return (
    <main
      style={{
        minHeight: '60vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '4rem 1.5rem',
        textAlign: 'center',
      }}
    >
      <div style={{ maxWidth: '28rem' }}>
        <div style={{ fontSize: '2.5rem', marginBottom: '1rem', lineHeight: 1 }} aria-hidden="true">
          🛠️
        </div>
        <h1 style={{ fontSize: '1.25rem', fontWeight: 600, margin: 0, color: 'var(--site-ink, #1f2328)' }}>
          {notice}
        </h1>
        <p style={{ marginTop: '0.75rem', fontSize: '0.9rem', opacity: 0.7, color: 'var(--site-ink, #57606a)' }}>
          该页面正在维护更新，稍后再来看看。
        </p>
      </div>
    </main>
  )
}
