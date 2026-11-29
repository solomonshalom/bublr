import { useAuthState } from 'react-firebase-hooks/auth'

import { auth } from '../../../lib/firebase'
import { ApiKeyManager } from '../../../components/api-key-section'
import { LoadingContainer } from '../../../components/loading-container'

import DashboardLayout, {
  DashboardBody,
  useSidebar,
} from '../../../components/dashboard/dashboard-layout'
import PageHeader from '../../../components/dashboard/page-header'
import { DsSection } from '../../../components/dashboard/ds-section'

function DeveloperContent() {
  const { toggle } = useSidebar()
  const [user] = useAuthState(auth)

  return (
    <>
      <PageHeader title="Developer" onToggleSidebar={toggle} />
      <DashboardBody>
        <LoadingContainer isLoading={!user}>
          {/* The manager's own first line says what keys are for */}
          <DsSection title="API keys">
            {user && <ApiKeyManager userId={user.uid} />}
          </DsSection>
        </LoadingContainer>
      </DashboardBody>
    </>
  )
}

export default function SettingsDeveloper() {
  return <DeveloperContent />
}

SettingsDeveloper.getLayout = function SettingsDeveloperLayout(page) {
  return <DashboardLayout pageTitle="Developer">{page}</DashboardLayout>
}
