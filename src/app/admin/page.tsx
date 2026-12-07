import { isAdminSessionActive } from '@/lib/admin-auth';
import AdminDashboard from './AdminDashboard';
import AdminLoginForm from './AdminLoginForm';

export const dynamic = 'force-dynamic';

export default function AdminPage() {
  const authenticated = isAdminSessionActive();

  if (!authenticated) {
    return <AdminLoginForm />;
  }

  return <AdminDashboard />;
}
