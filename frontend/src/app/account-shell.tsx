'use client';
import { LanaiLogo, WorkspaceSkeleton } from './brand';
import { Building2, X } from 'lucide-react';
import { useRef } from 'react';
import Architecture from './architecture';
import Landing from './landing';
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
  type FormEvent,
} from 'react';
type Org = { id: string; name: string; role: string };
type User = { id: string; name: string; email: string };
type Records = Record<string, Array<{ id: string; [key: string]: string | number }>>;
type Account = {
  initialRecords: Records | null;
  createOrg: () => void;
  addOrg: (org: Org) => void;
  user: User;
  organization: Org;
  organizations: Org[];
  switchOrg: (id: string) => void;
  logout: () => void;
};
const Context = createContext<Account | null>(null);
export function useAccount() {
  return useContext(Context)!;
}
export default function AccountShell({
  children,
  hasSession,
}: {
  children: ReactNode;
  hasSession: boolean;
}) {
  const [otp, setOtp] = useState<{ challenge: string; email: string; delivery: string } | null>(
    null,
  );
  const [showLogin, setShowLogin] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const [creating, setCreating] = useState(false);
  useEffect(() => {
    if (creating) dialog.current?.showModal();
  }, [creating]);
  const [account, setAccount] = useState<{
      user: User;
      organizations: Org[];
      records: Records;
      selected: string;
    } | null>(null),
    [selected, setSelected] = useState(''),
    [loading, setLoading] = useState(hasSession),
    [signup, setSignup] = useState(false),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  async function load() {
    try {
      const preferred = localStorage.getItem('reos-organization');
      const r = await fetch('/api/bootstrap', {
        cache: 'no-store',
        headers: preferred ? { 'x-organization-id': preferred } : {},
      });
      if (r.status === 401) {
        setAccount(null);
        return;
      }
      const d = await r.json();
      if (!r.ok) throw Error(d.error);
      setAccount(d);
      setSelected(d.selected || '');
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load account');
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    if (hasSession) load();
    const sync = (event: StorageEvent) => {
      if (event.key === 'reos-session-change') location.reload();
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const r = await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          challenge: otp?.challenge,
          action: signup ? 'signup' : 'login',
          ...Object.fromEntries(new FormData(e.currentTarget)),
        }),
      });
      const d = await r.json();
      if (!r.ok) throw Error(d.error);
      if (d.challenge) {
        setOtp(d);
        return;
      }
      setOtp(null);
      localStorage.setItem('reos-session-change', String(Date.now()));
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Sign in failed');
    } finally {
      setBusy(false);
    }
  }
  async function logout() {
    const r = await fetch('/api/auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'logout' }),
    });
    if (r.ok) {
      setAccount(null);
      setSignup(false);
      setError('');
      setOtp(null);
      setShowLogin(false);
      localStorage.removeItem('reos-organization');
      localStorage.setItem('reos-session-change', String(Date.now()));
    }
  }
  const organization = account?.organizations.find((o) => o.id === selected);
  function addOrg(org: Org) {
    setAccount((previous) =>
      previous ? { ...previous, organizations: [...previous.organizations, org] } : previous,
    );
    localStorage.setItem('reos-organization', org.id);
    setSelected(org.id);
    dialog.current?.close();
  }
  if (loading) return <WorkspaceSkeleton />;
  if (account && !organization)
    return (
      <main className="auth-page">
        <section className="auth-card">
          <LanaiLogo />
          <h1>Create an organization</h1>
          <NewOrganization done={addOrg} />
          <button className="text-button" onClick={logout}>
            Sign out
          </button>
        </section>
      </main>
    );
  if (!account && !showLogin && error)
    return (
      <main className="auth-page">
        <section className="auth-card">
          <LanaiLogo />
          <p role="alert">{error}</p>
          <button
            className="button dark"
            onClick={() => {
              setLoading(true);
              load();
            }}
          >
            Try again
          </button>
        </section>
      </main>
    );
  if (!account && !showLogin)
    return (
      <Landing
        signIn={() => setShowLogin(true)}
        signUp={() => {
          setSignup(true);
          setShowLogin(true);
        }}
      />
    );
  if (!account || !organization)
    return (
      <main className="auth-page access-page">
        <div className="access-intro">
          <div className="auth-brand">
            <LanaiLogo />
          </div>
          <h2>{signup ? 'Start your portfolio.' : 'Your portfolio awaits.'}</h2>
          <p>
            {signup
              ? 'Your first organization is created with your account. Add teammates and more organizations whenever you’re ready.'
              : 'One sign-in for your buildings, teams and finances.'}
          </p>
          <Architecture />
        </div>
        <section className="auth-card">
          <button
            className="text-button back-home"
            onClick={() => {
              setOtp(null);
              setShowLogin(false);
              setSignup(false);
              setError('');
            }}
          >
            Back to home
          </button>

          <h1>{otp ? 'Verify your email' : signup ? 'Create your account' : 'Welcome back'}</h1>
          <p>
            {otp
              ? 'Enter the six-digit code sent to ' + otp.email + '. It expires in 10 minutes.'
              : signup
                ? 'Name your first organization below.'
                : 'Sign in to your organization’s workspace.'}
          </p>
          <form onSubmit={submit}>
            <div hidden={!!otp}>
              {signup && (
                <>
                  <label className="field">
                    Your name
                    <input name="name" required maxLength={100} autoComplete="name" />
                  </label>
                  <label className="field">
                    Organization name
                    <input
                      name="organization"
                      required
                      maxLength={100}
                      placeholder="Organization name"
                    />
                  </label>
                  <small className="signup-note">You’ll be the owner of this organization.</small>
                </>
              )}
              <label className="field">
                Email
                <input name="email" required type="email" autoComplete="email" />
              </label>
              <label className="field">
                Password
                <input
                  name="password"
                  required
                  type="password"
                  minLength={12}
                  maxLength={128}
                  autoComplete={signup ? 'new-password' : 'current-password'}
                />
                <small>At least 12 characters</small>
              </label>
            </div>
            {otp && (
              <>
                <label className="field">
                  Verification code
                  <input
                    name="code"
                    required
                    inputMode="numeric"
                    pattern="[0-9]{6}"
                    maxLength={6}
                    autoComplete="one-time-code"
                    autoFocus
                  />
                </label>
                <button
                  className="text-button"
                  type="button"
                  onClick={() => {
                    setOtp(null);
                    setError('');
                  }}
                >
                  Back to details or request a new code
                </button>
              </>
            )}
            {error && (
              <div className="error" role="alert">
                {error}
              </div>
            )}
            <button className="button dark" disabled={busy}>
              {busy ? 'Please wait…' : otp ? 'Verify code' : signup ? 'Create account' : 'Sign in'}
            </button>
          </form>
          <button
            className="text-button"
            onClick={() => {
              setOtp(null);
              setSignup(!signup);
              setError('');
            }}
          >
            {signup ? 'Already have an account? Sign in' : 'Create an account & organization'}
          </button>
          <p className="auth-note">
            Your organization’s records are accessible only to its members.
          </p>
        </section>
      </main>
    );
  return (
    <Context.Provider
      value={{
        initialRecords: account.selected === selected ? account.records : null,
        addOrg,
        createOrg: () => setCreating(true),
        user: account.user,
        organization,
        organizations: account.organizations,
        switchOrg: (id) => {
          localStorage.setItem('reos-organization', id);
          setAccount({ ...account, selected: '' });
          setSelected(id);
        },
        logout,
      }}
    >
      <div key={organization.id}>{children}</div>
      {creating && (
        <dialog
          onClose={() => setCreating(false)}
          className="new-org-dialog"
          ref={dialog}
          aria-label="New organization"
        >
          <button
            className="close"
            onClick={() => dialog.current?.close()}
            aria-label="Close organization form"
          >
            <X size={19} />
          </button>
          <Building2 size={28} />
          <h2>Create an organization</h2>
          <p>You’ll own a separate workspace with its own properties, members and reports.</p>
          <NewOrganization done={addOrg} />
        </dialog>
      )}
    </Context.Provider>
  );
}
export function OrganizationSettings() {
  const account = useAccount();
  const [members, setMembers] = useState<
      { id: string; name: string; email: string; role: string }[]
    >([]),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const admin = ['owner', 'admin'].includes(account.organization.role);
  async function load() {
    if (!admin) return;
    const r = await fetch('/api/auth', {
      headers: { 'x-organization-id': account.organization.id },
    });
    if (r.ok) setMembers((await r.json()).members);
    else {
      setMembers([]);
      setError('Access changed. Reload to refresh your organizations.');
    }
  }
  useEffect(() => {
    load();
  }, [account.organization.id]);
  async function submit(e: FormEvent<HTMLFormElement>, action: string) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const form = e.currentTarget;
    try {
      const r = await fetch('/api/auth', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-organization-id': account.organization.id,
        },
        body: JSON.stringify({ action, ...Object.fromEntries(new FormData(form)) }),
      });
      const d = await r.json();
      if (!r.ok) throw Error(d.error);
      form.reset();
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to save');
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel statement">
      <div className="org-management">
        <div>
          <h2>Organization & access</h2>
          <p>Create a separate workspace for another team or business.</p>
        </div>
        <NewOrganization done={account.addOrg} />
      </div>
      <p>
        {account.organization.name} · Your role: {account.organization.role}
      </p>
      {admin && (
        <>
          <table>
            <thead>
              <tr>
                <th>MEMBER</th>
                <th>EMAIL</th>
                <th>ROLE</th>
                <th>ACCESS</th>
              </tr>
            </thead>
            <tbody>
              {members.map((m) => (
                <tr key={m.id}>
                  <td>{m.name}</td>
                  <td>{m.email}</td>
                  <td>{m.role}</td>
                  <td>
                    {m.role !== 'owner' &&
                      (account.organization.role === 'owner' || m.role !== 'admin') && (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            if (
                              confirm(
                                'Remove ' + m.email + ' from ' + account.organization.name + '?',
                              )
                            )
                              submit(e, 'remove');
                          }}
                        >
                          <input type="hidden" name="email" value={m.email} />
                          <button className="text-button" disabled={busy}>
                            Remove
                          </button>
                        </form>
                      )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <h3>Add a member or update their role</h3>
          <p>
            The person must create an account first. Their other organization’s records remain
            separate.
          </p>
          <form onSubmit={(e) => submit(e, 'member')}>
            <label className="field">
              Member email
              <input name="email" type="email" required />
            </label>
            <label className="field">
              Role
              <select name="role">
                <option value="viewer">Viewer — read only</option>
                <option value="editor">Editor — manage operational records</option>
                {account.organization.role === 'owner' && (
                  <option value="admin">Administrator — manage fees and members</option>
                )}
              </select>
            </label>
            <button disabled={busy} className="button dark">
              Save member
            </button>
          </form>
        </>
      )}
      {error && (
        <div role="alert" className="error">
          {error}
        </div>
      )}
    </section>
  );
}

function NewOrganization({ done }: { done: (org: Org) => void }) {
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const name = String(new FormData(form).get('name')).trim();
    if (!name) {
      setError('Enter an organization name');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'organization', name }),
      });
      const result = await response.json();
      if (!response.ok) throw Error(result.error);
      form.reset();
      done({ name, id: result.id, role: 'owner' });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to create the organization');
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="org-create">
      <label className="field">
        Organization name
        <input name="name" required maxLength={100} placeholder="Company or team name" />
      </label>
      <button className="button dark" disabled={busy}>
        {busy ? 'Creating?' : 'Create organization'}
      </button>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}
