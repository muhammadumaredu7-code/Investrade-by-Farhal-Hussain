import { Navigate, useParams } from 'react-router-dom'
import { useAuth } from '../../../context/authContext.js'
import DashboardWelcome from '../../../components/client/Dashboard/DashboardWelcome.jsx'
import ClientSidebar from '../../../components/client/Dashboard/Sidebar.jsx'

const Dashboard = () => {
  const { user } = useAuth()
  const { userId } = useParams()
  const currentUserId = user?._id || user?.id

  if (!currentUserId) return null

  const canonicalPath = `/dashboard/${encodeURIComponent(currentUserId)}`
  if (userId !== currentUserId) {
    return <Navigate to={canonicalPath} replace />
  }

  return (
    <>
    <ClientSidebar />
    <DashboardWelcome user={user} />
    </>
  )
}

export default Dashboard
