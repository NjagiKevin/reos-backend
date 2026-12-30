'use client';
import { useRef, useState, type FormEvent } from 'react';
import {
  ArrowUpRight,
  ArrowRight,
  ArrowDown,
  Building2,
  Wallet,
  FileText,
  Wrench,
  Check,
  CheckCircle2,
  X,
  Users,
  Menu,
} from 'lucide-react';
import { LanaiLogo } from './brand';
import Architecture from './architecture';
import './landing.css';

const cases = [
  {
    icon: Building2,
    title: 'Properties & leases',
    heading: 'Find the next available unit.',
    copy: 'Check occupancy across your buildings, add a unit and connect a new resident to their lease.',
    label: 'Garden Court',
    stat: '18 of 20 units occupied',
    rows: [
      ['Unit 04A', 'Available'],
      ['Unit 04B', 'Occupied'],
      ['Unit 04C', 'Available'],
    ],
  },
  {
    icon: Wallet,
    title: 'Rent collection',
    heading: 'See who still owes rent.',
    copy: 'Issue invoices, record partial payments and check the remaining balance before following up.',
    label: 'Unit 04B',
    stat: '$350 outstanding',
    rows: [
      ['Monthly rent', '$1,200'],
      ['Payment received', '$850'],
      ['Balance due', '$350'],
    ],
  },
  {
    icon: Wrench,
    title: 'Maintenance',
    heading: 'Follow a repair from start to finish.',
    copy: 'Log a request against a unit, set its priority and update the status as work progresses.',
    label: 'Maintenance log',
    stat: '2 active requests',
    rows: [
      ['Leaking faucet', 'Open'],
      ['Intercom repair', 'In progress'],
      ['Light fitting', 'Resolved'],
    ],
  },
  {
    icon: FileText,
    title: 'Owner reporting',
    heading: 'Explain every owner payout.',
    copy: 'Bring rent receipts, expenses and management fees together in a monthly statement you can print or export.',
    label: 'Monthly statement',
    stat: '$16,300 net income',
    rows: [
      ['Rent collected', '$20,000'],
      ['Operating expenses', '−$1,700'],
      ['Management fee', '−$2,000'],
    ],
  },
  {
    icon: Users,
    title: 'Team access',
    heading: 'Give each team its own space.',
    copy: 'Switch between organizations, choose who can edit records and give viewers read-only access to their portfolio.',
    label: 'Garden Court',
    stat: '3 team members',
    rows: [
      ['Maya', 'Owner'],
      ['Sam', 'Editor'],
      ['Alex', 'Viewer'],
    ],
  },
];
export default function Landing({ signIn, signUp }: { signIn: () => void; signUp: () => void }) {
  const [active, setActive] = useState(0),
    [menu, setMenu] = useState(false),
    [busy, setBusy] = useState(false),
    [sent, setSent] = useState(false),
    [error, setError] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const item = cases[active];
  function demo() {
    setMenu(false);
    setError('');
    setSent(false);
    dialog.current?.showModal();
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/demo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(Object.fromEntries(new FormData(e.currentTarget))),
      });
      if (!response.ok) throw Error();
      setSent(true);
    } catch {
      setError('We couldn’t save your request. Check your details and try again.');
    } finally {
      setBusy(false);
    }
  }
  const logo = (
    <a className="re-logo" href="#home">
      <LanaiLogo />
    </a>
  );
  return (
    <main className="re-home" id="home">
      <div className="re-wrap">
        <div className="re-bar">
          {logo}
          <div className={'re-links ' + (menu ? 're-open' : '')} onClick={() => setMenu(false)}>
            <a href="#home">Overview</a>
            <a href="#uses">Use cases</a>
            <a href="#faq">FAQs</a>
            <button className="signup-mobile" onClick={signUp}>
              Create account
            </button>
          </div>
          <div className="re-buttons">
            <button onClick={signIn}>Sign in</button>
            <button className="re-signup" onClick={signUp}>
              Create account
            </button>
            <button className="re-btn" onClick={demo}>
              Request a demo <ArrowUpRight />
            </button>
            <button
              aria-label="Menu"
              aria-expanded={menu}
              className="re-menu"
              onClick={() => setMenu(!menu)}
            >
              {menu ? <X /> : <Menu />}
            </button>
          </div>
        </div>
        <div className="re-hero">
          <div className="re-copy">
            <div className="re-kicker">
              <span />
              PROPERTY MANAGEMENT SOFTWARE
            </div>
            <h1>
              Your properties,
              <br />
              <em>in one place.</em>
            </h1>
            <p>
              Manage leases, track rent, coordinate repairs and share owner statements from one
              workspace.
            </p>
            <div className="re-buttons">
              <button className="re-btn" onClick={demo}>
                Request a demo <ArrowUpRight />
              </button>
              <a href="#uses">
                Explore use cases <ArrowDown size={17} />
              </a>
            </div>
          </div>
          <div className="re-scene" aria-label="Illustration with sample portfolio activity">
            <Architecture />
            <div className="re-payment">
              <span>
                <Check size={22} />
              </span>
              <div>
                Rent received<strong>$1,200.00</strong>
              </div>
            </div>
            <div className="re-occupancy">
              <div>
                Occupancy<strong>92%</strong>
              </div>
              <div className="re-chart">
                {[38, 60, 44, 75, 64, 92, 100].map((h, i) => (
                  <i key={i} style={{ height: h + '%', animationDelay: i * 0.1 + 's' }} />
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
      <section id="uses">
        <div className="re-wrap">
          <div className="re-kicker">USE CASES</div>
          <h2>What can you do with Lanai?</h2>
          <div className="re-choices">
            {cases.map(({ title, icon: Icon }, i) => (
              <button key={title} aria-pressed={i === active} onClick={() => setActive(i)}>
                <Icon size={19} />
                {title}
              </button>
            ))}
          </div>
          <div className="re-example" key={active} aria-live="polite">
            <div>
              <h3>{item.heading}</h3>
              <p>{item.copy}</p>
              <button onClick={demo}>
                Request a demo <ArrowRight size={18} />
              </button>
            </div>
            <div className="re-preview">
              <div className="re-kicker">{item.label} · Example</div>
              <strong>{item.stat}</strong>
              {item.rows.map(([name, value]) => (
                <div className="re-row" key={name}>
                  {name}
                  <b>{value}</b>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
      <section className="re-wrap" id="faq">
        <h2>Common questions</h2>
        {[
          [
            'Can I manage several organizations?',
            'Yes. Switch organizations in the sidebar. Each one has separate members, property records and reports.',
          ],
          [
            'Can my team work together?',
            'Yes. Add registered users in Settings and choose administrator, editor or viewer access.',
          ],
          [
            'What can I show an owner?',
            'Choose a property and reporting month to print an owner statement or download a CSV with receipts, expenses, fees and net income.',
          ],
        ].map(([q, a]) => (
          <details key={q}>
            <summary>{q}</summary>
            <p>{a}</p>
          </details>
        ))}
      </section>
      <div className="re-end">
        <div className="re-wrap">
          <h2>See Lanai in action.</h2>
          <button className="re-btn" onClick={demo}>
            Request a demo <ArrowUpRight />
          </button>
        </div>
      </div>
      <div className="re-wrap re-bar">
        {logo}
        <button onClick={signIn}>
          Sign in <ArrowRight size={16} />
        </button>
      </div>
      <dialog ref={dialog} aria-labelledby="demo-heading">
        <button className="re-close" aria-label="Close" onClick={() => dialog.current?.close()}>
          <X />
        </button>
        {sent ? (
          <div role="status">
            <CheckCircle2 size={38} />
            <h2 id="demo-heading">Request received.</h2>
            <p>Thanks for your interest in Lanai. Your demo request has been saved.</p>
            <button className="re-btn" onClick={() => dialog.current?.close()}>
              Done
            </button>
          </div>
        ) : (
          <>
            <h2 id="demo-heading">Request a demo</h2>
            <p>Tell us a little about your portfolio.</p>
            <form onSubmit={submit}>
              <label>
                Your name
                <input required name="name" autoComplete="name" maxLength={100} pattern=".*\S.*" />
              </label>
              <label>
                Work email
                <input type="email" required name="email" autoComplete="email" maxLength={254} />
              </label>
              <label>
                Organization
                <input
                  name="organization"
                  required
                  autoComplete="organization"
                  maxLength={120}
                  pattern=".*\S.*"
                />
              </label>
              <label>
                Number of units
                <select name="units">
                  {['1–10', '11–50', '51–200', '201+'].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
              {error && <div role="alert">{error}</div>}
              <button className="re-btn" disabled={busy}>
                {busy ? 'Saving…' : 'Send request'} <ArrowRight />
              </button>
            </form>
          </>
        )}
      </dialog>
    </main>
  );
}
