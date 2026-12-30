import type { Metadata } from 'next';
import './globals.css';
import './brand.css';
import { cookies } from 'next/headers';
import AccountShell from './account-shell';
import Workspace from './workspace';
export const metadata: Metadata = {
  title: 'Lanai | Property workspace',
  description:
    'Manage leases, rent, repairs and owner statements across your properties with Lanai.',
};
export default async function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <AccountShell hasSession={(await cookies()).has('reos_session')}>
          <Workspace />
        </AccountShell>
        {children}
      </body>
    </html>
  );
}
