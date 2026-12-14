import WorkspaceHub from '../../components/WorkspaceHub'
import { getWorkspaceHubProps } from '../../../../lib/admin/adminRoutes'
import { AUTOMATION_PLANNED } from '../automation/AutomationWorkspace'

export default function ProjectWorkspace() {
  return (
    <WorkspaceHub
      {...getWorkspaceHubProps('/admin/projects')}
      planned={AUTOMATION_PLANNED}
    />
  )
}
