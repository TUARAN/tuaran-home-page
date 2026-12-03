import WorkspaceHub from '../../components/WorkspaceHub'
import { getWorkspaceHubProps } from '../../../../lib/admin/adminRoutes'
import { AUTOMATION_PLANNED } from '../automation/AutomationWorkspace'
import { PRIVATE_PLANNED } from '../private-data/PrivateDataWorkspace'

export default function ProjectWorkspace() {
  return (
    <WorkspaceHub
      {...getWorkspaceHubProps('/admin/projects')}
      planned={[...AUTOMATION_PLANNED, ...PRIVATE_PLANNED]}
    />
  )
}
