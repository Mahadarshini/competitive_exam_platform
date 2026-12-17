
import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  BrowserRouter,
  Routes,
  Route,
  Link,
  NavLink,
  useNavigate,
  useParams,
} from 'react-router-dom';
import api from './api';
import './index.css';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';

const status = [
  'Interested',
  'To Apply',
  'Applied',
  'Exam Completed',
  'Result Awaited',
];

const DATE_STATUSES = [
  'official notification',
  'official tentative calendar',
  'news report of official calendar',
  'not announced',
];

const today = () => new Date().toISOString().slice(0, 10);

// Short date-status label for an exam card.
function dateBadge(x) {
  const t = today();

  if (
    x.application_end &&
    x.application_end >= t &&
    (!x.application_start || x.application_start <= t)
  ) {
    return ['Last date ' + x.application_end, 'bg-green-100 text-green-800'];
  }

  if (x.application_start && x.application_start > t) {
    return ['Opens ' + x.application_start, 'bg-blue-100 text-blue-800'];
  }

  if (x.exam_date && x.exam_date >= t) {
    return ['Exam ' + x.exam_date, 'bg-blue-100 text-blue-800'];
  }

  return ['Dates not announced', 'bg-slate-100 text-slate-600'];
}

function Chips({ items, tone = 'bg-slate-100 text-slate-700' }) {
  if (!items?.length) return null;

  return (
    <div className="mt-1 flex flex-wrap gap-1">
      {items.map((x) => (
        <span
          key={x}
          className={'rounded-full px-2 py-0.5 text-xs ' + tone}
        >
          {x}
        </span>
      ))}
    </div>
  );
}

// "Subject: topic, topic" per line <-> [{subject, topics}]
function subjectsToText(subjects) {
  return (subjects || [])
    .map((x) =>
      x.topics.length ? x.subject + ': ' + x.topics.join(', ') : x.subject
    )
    .join('\n');
}

function textToSubjects(text) {
  return (text || '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const i = line.indexOf(':');
      const subject = (i < 0 ? line : line.slice(0, i)).trim();
      const topics =
        i < 0
          ? []
          : line
              .slice(i + 1)
              .split(',')
              .map((t) => t.trim())
              .filter(Boolean);
      return { subject, topics };
    });
}

function useFetch(path) {
  const [d, setD] = useState(null);
  const [e, setE] = useState('');

  useEffect(() => {
    api
      .get(path)
      .then((r) => setD(r.data))
      .catch((x) =>
        setE(x.response?.data?.detail || 'Unable to load data')
      );
  }, [path]);

  return { d, e, setD };
}

function Layout({ children }) {
  const nav = [
    'Dashboard',
    'Profile',
    'Exams',
    'Eligibility',
    'Compare',
    'Recommendations',
    'Preparation',
    'Applications',
    'Notifications',
  ];

  const [u, setU] = useState(
    JSON.parse(localStorage.getItem('user') || 'null')
  );

  let go = useNavigate();

  function out() {
    localStorage.clear();
    setU(null);
    go('/login');
  }

  return (
    <>
      <header className="bg-ink text-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4">
          <Link to="/" className="font-bold">
            ExamCompass AI
          </Link>

          <div>
            {u ? (
              <>
                <span className="mr-3 text-sm">
                  Hi, {u.name}
                </span>

                <button onClick={out} className="text-sm">
                  Logout
                </button>
              </>
            ) : (
              <Link to="/login">Login</Link>
            )}
          </div>
        </div>
      </header>

      {u && (
        <div className="mx-auto grid max-w-7xl grid-cols-1 gap-5 p-5 md:grid-cols-[180px_1fr]">
          <aside className="card h-fit">
            <nav>
              {nav.map((x) => (
                <NavLink
                  key={x}
                  className="nav"
                  to={
                    '/' +
                    (x === 'Dashboard'
                      ? 'dashboard'
                      : x.toLowerCase())
                  }
                >
                  {x}
                </NavLink>
              ))}

              {u.is_admin && (
                <NavLink className="nav" to="/admin">
                  Admin
                </NavLink>
              )}
            </nav>
          </aside>

          <main>{children}</main>
        </div>
      )}

      {!u && children}
    </>
  );
}

function Landing() {
  return (
    <div className="mx-auto max-w-5xl px-6 py-20 text-center">
      

      <h1 className="mt-5 text-5xl font-bold text-ink">
        Find exams that fit your preparation.
      </h1>

      <p className="mx-auto mt-5 max-w-2xl text-lg text-slate-600">
        ExamCompass combines your profile, target syllabus and
        preparation progress to explain potentially suitable
        competitive exams.
      </p>

      <Link
        className="btn mt-8 inline-block"
        to="/register"
      >
        Start your journey
      </Link>

      <div className="mt-14 grid gap-4 text-left md:grid-cols-3">
        {[
          'Eligibility-aware',
          'Syllabus intelligence',
          'Actionable timelines',
        ].map((x, i) => (
          <div className="card" key={x}>
            <b>{x}</b>

            <p className="mt-2 text-sm text-slate-600">
              {
                [
                  'profile matching with clear verification reminders.',
                  'similarity and preparation-overlap explanations.',
                  'Application statuses and deadline-aware notifications.',
                ][i]
              }
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

function Auth({ register = false }) {
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
  });

  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  let go = useNavigate();

  async function submit(e) {
    e.preventDefault();
    setBusy(true);

    try {
      let r = await api.post(
        '/auth/' + (register ? 'register' : 'login'),
        form
      );

      localStorage.setItem(
        'token',
        r.data.access_token
      );

      localStorage.setItem(
        'user',
        JSON.stringify(r.data.user)
      );

      go('/dashboard');
      location.reload();
    } catch (x) {
      setErr(
        x.response?.data?.detail ||
          'Please check your details'
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto mt-16 max-w-md card">
      <h2 className="text-2xl font-bold">
        {register ? 'Create account' : 'Welcome back'}
      </h2>

      <p className="mb-5 text-sm text-slate-500">
        {register
          ? 'Begin your personalised exam plan.'
          : 'Log in to your dashboard.'}
      </p>

      <form onSubmit={submit} className="space-y-3">
        {register && (
          <input
            className="input"
            placeholder="Full name"
            required
            onChange={(e) =>
              setForm({
                ...form,
                name: e.target.value,
              })
            }
          />
        )}

        <input
          className="input"
          type="email"
          placeholder="Email"
          required
          onChange={(e) =>
            setForm({
              ...form,
              email: e.target.value,
            })
          }
        />

        <input
          className="input"
          type="password"
          minLength="8"
          placeholder="Password (8+ characters)"
          required
          onChange={(e) =>
            setForm({
              ...form,
              password: e.target.value,
            })
          }
        />

        {err && (
          <p className="text-sm text-red-600">
            {err}
          </p>
        )}

        <button
          disabled={busy}
          className="btn w-full"
        >
          {busy
            ? 'Please wait…'
            : register
              ? 'Register'
              : 'Login'}
        </button>
      </form>

      <p className="mt-4 text-sm">
        {register
          ? 'Already registered? '
          : 'New here? '}

        <Link
          className="text-blue-600"
          to={register ? '/login' : '/register'}
        >
          {register ? 'Login' : 'Register'}
        </Link>
      </p>
    </div>
  );
}

function Dashboard() {
  let { d: rec } = useFetch('/recommendations');
  let { d: notes } = useFetch('/notifications');
  let { d: prep } = useFetch('/preparation');

  return (
    <Page
      title="Student dashboard"
      sub="Your preparation-aware opportunity overview."
    >
      <div className="grid gap-4 md:grid-cols-3">
        <Metric
          label="Recommended exams"
          value={rec?.length ?? '…'}
        />

        <Metric
          label="Preparation subjects"
          value={prep?.length ?? '…'}
        />

        <Metric
          label="Notifications"
          value={notes?.length ?? '…'}
        />
      </div>

      <section className="card mt-5">
        <h3 className="font-bold">
          Top recommendations
        </h3>

        {rec?.slice(0, 3).map((x) => (
          <div
            className="mt-3 border-t pt-3"
            key={x.exam.id}
          >
            <Link
              className="font-semibold text-blue-600"
              to={'/exams/' + x.exam.id}
            >
              {x.exam.name}
            </Link>

            <span className="ml-2 tag">
              {x.score}% fit score
            </span>

            <p className="text-sm">
              Similarity {x.similarity}% · Preparation{' '}
              {x.preparation_overlap}%
            </p>
          </div>
        ))}
      </section>
    </Page>
  );
}

function Metric(p) {
  return (
    <div className="card">
      <p className="text-sm text-slate-500">
        {p.label}
      </p>

      <b className="text-3xl text-ink">
        {p.value}
      </b>
    </div>
  );
}

function Page({ title, sub, children }) {
  return (
    <>
      <h1 className="text-3xl font-bold text-ink">
        {title}
      </h1>

      {sub && (
        <p className="mb-5 mt-1 text-slate-600">
          {sub}
        </p>
      )}

      {children}
    </>
  );
}

const STATUS_TONES = {
  eligible: 'bg-green-100 text-green-800',
  conditional: 'bg-blue-100 text-blue-800',
  incomplete: 'bg-amber-100 text-amber-900',
  not_eligible: 'bg-red-100 text-red-800',
};

const CHECK_ICONS = {
  pass: ['✓', 'text-green-700'],
  conditional: ['!', 'text-blue-700'],
  unknown: ['?', 'text-amber-700'],
  fail: ['✗', 'text-red-700'],
};

function StatusBadge({ status, label }) {
  return (
    <span
      className={
        'whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ' +
        (STATUS_TONES[status] || 'bg-slate-100')
      }
    >
      {label}
    </span>
  );
}

function CheckList({ checks }) {
  return (
    <ul className="mt-2 space-y-1 text-sm">
      {checks.map((c, i) => {
        const [icon, tone] = CHECK_ICONS[c.status] || ['·', ''];
        return (
          <li key={i} className="flex gap-2">
            <b className={'w-4 shrink-0 ' + tone}>{icon}</b>
            <span>
              <b>{c.rule}:</b> {c.message}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

const QUALIFICATIONS = [
  '10th pass',
  '12th pass',
  'Diploma',
  'Bachelor degree',
  'Master degree',
  'Professional degree',
];

const CATEGORY_OPTIONS = [
  ['GEN', 'General'],
  ['EWS', 'EWS'],
  ['OBC', 'OBC (non-creamy layer)'],
  ['SC', 'SC'],
  ['ST', 'ST'],
];

function Profile() {
  let { d: me, setD } = useFetch('/users/me');
  let { d: attempts, setD: setAttempts } = useFetch('/attempts');
  const [overview, setOverview] = useState(null);
  const [showAll, setShowAll] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const loadOverview = () =>
    api.get('/eligibility').then((r) => setOverview(r.data));

  useEffect(() => {
    loadOverview();
  }, []);

  if (!me || !attempts || !overview) {
    return <Page title="Profile">Loading…</Page>;
  }

  const level = QUALIFICATIONS.indexOf(me.qualification);
  const graduate = level >= 3;
  const set = (key, value) => setD({ ...me, [key]: value });

  const targetOptions = overview.filter(
    (x) =>
      showAll ||
      x.status === 'eligible' ||
      x.status === 'conditional' ||
      x.exam_id === me.target_exam_id
  );

  function save(e) {
    e.preventDefault();
    setErr('');
    setMsg('');

    api
      .put('/users/me', me)
      .then((r) => {
        setD(r.data);
        return api.put(
          '/attempts',
          attempts
            .filter((a) => a.used !== null && a.used !== '')
            .map((a) => ({ group: a.group, used: Number(a.used) }))
        );
      })
      .then((r) => {
        setAttempts(r.data);
        return loadOverview();
      })
      .then(() => setMsg('Saved. Eligibility and recommendations are updated.'))
      .catch((x) => {
        const detail = x.response?.data?.detail;
        setErr(typeof detail === 'string' ? detail : 'Could not save. Check the fields.');
      });
  }

  let select = (label, key, options, required = false) => (
    <label className="text-sm" key={key}>
      {label}
      <select
        required={required}
        className="input mt-1"
        value={me[key] || ''}
        onChange={(e) => set(key, e.target.value || null)}
      >
        <option value="">Select</option>
        {options.map((x) => {
          const [value, text] = Array.isArray(x) ? x : [x, x];
          return (
            <option key={value} value={value}>
              {text}
            </option>
          );
        })}
      </select>
    </label>
  );

  let tick = (label, key) => (
    <label className="flex items-center gap-2 text-sm" key={key}>
      <input
        type="checkbox"
        checked={!!me[key]}
        onChange={(e) => set(key, e.target.checked)}
      />
      {label}
    </label>
  );

  const counts = overview.reduce(
    (acc, x) => ({ ...acc, [x.status]: (acc[x.status] || 0) + 1 }),
    {}
  );
  const thisYear = new Date().getFullYear();

  return (
    <Page
      title="Your profile"
      sub="These details decide which exams you are eligible for. Age is checked on each exam's official cut-off date."
    >
      <form onSubmit={save} className="space-y-4">
        <section className="card grid gap-3 md:grid-cols-2">
          <h2 className="font-bold md:col-span-2">Personal details</h2>

          <label className="text-sm">
            Name
            <input
              className="input mt-1"
              required
              value={me.name || ''}
              onChange={(e) => set('name', e.target.value)}
            />
          </label>

          <label className="text-sm">
            Date of birth
            <input
              className="input mt-1"
              required
              type="date"
              max={today()}
              value={me.date_of_birth || ''}
              onChange={(e) => set('date_of_birth', e.target.value || null)}
            />
          </label>

          {select('Gender', 'gender', ['Male', 'Female', 'Transgender'], true)}
          {select('Marital status', 'marital_status', ['Unmarried', 'Married', 'Other'], true)}
          {select('Category', 'category', CATEGORY_OPTIONS, true)}
          {select('Nationality', 'nationality', ['Indian', 'Other'], true)}

          <div className="flex flex-wrap gap-6 md:col-span-2">
            {tick('Person with benchmark disability (PwBD)', 'pwbd')}
            {tick('Ex-serviceman', 'ex_serviceman')}
          </div>

          {select('State / UT', 'state', [
            'Andhra Pradesh', 'Assam', 'Bihar', 'Delhi', 'Gujarat',
            'Karnataka', 'Kerala', 'Madhya Pradesh', 'Maharashtra',
            'Rajasthan', 'Tamil Nadu', 'Telangana', 'Uttar Pradesh',
            'West Bengal', 'Other',
          ])}
        </section>

        <section className="card grid gap-3 md:grid-cols-2">
          <h2 className="font-bold md:col-span-2">Education</h2>

          {select('Highest qualification', 'qualification', QUALIFICATIONS, true)}
          {select('Status', 'qualification_status', ['Completed', 'Final year'], true)}

          {graduate &&
            select('Degree', 'degree', [
              'BA', 'BSc', 'BCom', 'BBA', 'BCA', 'BE', 'BTech', 'MBBS',
              'LLB', 'MBA', 'MSc', 'MCom', 'MA', 'Other',
            ], true)}

          {level >= 2 &&
            select('Specialization', 'specialization', [
              'General', 'Commerce', 'Science', 'Arts/Humanities',
              'Computer Science/IT', 'Engineering', 'Finance/Management',
              'Economics', 'Law', 'Medical', 'Agriculture', 'Other',
            ])}

          {level >= 1 &&
            select('Class 12 stream', 'class12_stream', [
              'Science (PCM)', 'Science (PCB)', 'Science (PCMB)',
              'Commerce', 'Arts/Humanities', 'Other',
            ])}

          <label className="text-sm">
            Percentage in highest qualification
            {me.qualification_status === 'Final year' ? ' (so far)' : ''}
            <input
              className="input mt-1"
              type="number"
              min="0"
              max="100"
              step="0.01"
              value={me.percentage ?? ''}
              onChange={(e) =>
                set('percentage', e.target.value === '' ? null : Number(e.target.value))
              }
            />
          </label>

          {graduate && (
            <label className="text-sm">
              Graduation year
              <select
                className="input mt-1"
                value={me.graduation_year || ''}
                onChange={(e) =>
                  set('graduation_year', e.target.value ? Number(e.target.value) : null)
                }
              >
                <option value="">Select year</option>
                {Array.from({ length: 20 }, (_, i) => thisYear + 3 - i).map((y) => (
                  <option key={y}>{y}</option>
                ))}
              </select>
            </label>
          )}
        </section>

        {attempts.length > 0 && (
          <section className="card grid gap-3 md:grid-cols-2">
            <h2 className="font-bold md:col-span-2">Attempts already used</h2>
            <p className="text-sm text-slate-500 md:col-span-2">
              Only exams with an attempt limit are listed. Leave blank if
              you have not attempted them.
            </p>

            {attempts.map((a, i) => (
              <label className="text-sm" key={a.group}>
                {a.group}
                <span className="block text-xs text-slate-500">
                  {a.exams.join(', ')}
                </span>
                <input
                  className="input mt-1"
                  type="number"
                  min="0"
                  max="50"
                  value={a.used ?? ''}
                  onChange={(e) => {
                    const n = [...attempts];
                    n[i] = { ...a, used: e.target.value === '' ? null : e.target.value };
                    setAttempts(n);
                  }}
                />
              </label>
            ))}
          </section>
        )}

        <section className="card">
          <h2 className="font-bold">Target exam</h2>
          <p className="mt-1 text-sm text-slate-600">
            {counts.eligible || 0} eligible ·{' '}
            {counts.conditional || 0} eligible if conditions are met ·{' '}
            {counts.incomplete || 0} need more profile details ·{' '}
            {counts.not_eligible || 0} not eligible.{' '}
            <Link className="text-blue-600" to="/eligibility">
              See why
            </Link>
          </p>

          <select
            className="input mt-3"
            value={me.target_exam_id || ''}
            onChange={(e) => set('target_exam_id', e.target.value ? +e.target.value : null)}
          >
            <option value="">Select a target exam</option>
            {targetOptions.map((x) => (
              <option key={x.exam_id} value={x.exam_id}>
                {x.exam} ({x.label})
              </option>
            ))}
          </select>

          <label className="mt-2 flex items-center gap-2 text-xs text-slate-600">
            <input
              type="checkbox"
              checked={showAll}
              onChange={(e) => setShowAll(e.target.checked)}
            />
            Show exams I am not eligible for
          </label>
        </section>

        <div>
          <button className="btn">Save profile</button>
          <span className="ml-2 text-sm text-green-600">{msg}</span>
          <span className="ml-2 text-sm text-red-600">{err}</span>
        </div>
      </form>
    </Page>
  );
}

function Exams() {
  let { d: exams, e } = useFetch('/exams');
  const [q, setQ] = useState('');

  let xs = exams?.filter((x) =>
    x.name.toLowerCase().includes(q.toLowerCase())
  );

  return (
    <Page
      title="Exam explorer"
      sub="Each exam shows where its dates come from. Always confirm in the official notification."
    >
      <input
        className="input mb-4"
        placeholder="Search exams"
        onChange={(e) => setQ(e.target.value)}
      />

      {e && <p>{e}</p>}

      <div className="grid gap-4 md:grid-cols-2">
        {xs?.map((x) => {
          const [label, tone] = dateBadge(x);

          return (
          <div className="card" key={x.id}>
            <h3 className="font-bold">{x.name}</h3>

            <p className="text-sm text-slate-500">
              {x.organization}
            </p>

            <div className="mt-2 flex flex-wrap gap-2 text-xs">
              <span className={'rounded-full px-2 py-0.5 ' + tone}>
                {label}
              </span>

              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-600">
                {x.subjects.length
                  ? x.subjects.length + ' syllabus subjects'
                  : 'No written syllabus'}
              </span>
            </div>

            <p className="my-2 text-sm">
              {x.description}
            </p>

            <Link
              className="text-sm font-semibold text-blue-600"
              to={'/exams/' + x.id}
            >
              View details →
            </Link>
          </div>
          );
        })}
      </div>
    </Page>
  );
}

function ExamDetail() {
  let { id } = useParams();
  let { d: x } = useFetch('/exams/' + id);

  if (!x) {
    return <Page title="Exam details">Loading…</Page>;
  }

  return (
    <Page title={x.name} sub={x.organization}>
      <div className="card space-y-3">
        <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
          <b>Information status:</b> {x.information_status}

          {x.last_verified && (
            <>
              {' · '}
              <b>Last verified:</b> {x.last_verified}
            </>
          )}
        </p>

        <p>{x.description}</p>

        <p>
          <b>Qualification:</b> {x.qualification}
          {' · '}
          <b>Age:</b> {x.min_age}–{x.max_age}
        </p>

        <p>
          <b>Vacancies:</b> {x.vacancies}
        </p>

        <p>
          <b>Selection:</b> {x.selection_process}
        </p>

        <div className="rounded-lg bg-slate-50 p-3 text-sm">
          <p>
            <b>Dates{x.cycle ? ' · ' + x.cycle : ''}:</b> Apply{' '}
            {x.application_start || 'TBA'}
            {' to '}
            {x.application_end || 'TBA'}
            {' · Exam '}
            {x.exam_date || 'TBA'}
          </p>

          <p className="text-slate-600">
            Source: {x.date_status || 'not announced'}
            {x.date_source_url && (
              <>
                {' · '}
                <a
                  className="text-blue-600"
                  target="_blank"
                  rel="noreferrer"
                  href={x.date_source_url}
                >
                  view source
                </a>
              </>
            )}
          </p>

          {x.date_notes && (
            <p className="text-slate-600">{x.date_notes}</p>
          )}
        </div>

        <a
          className="text-blue-600"
          target="_blank"
          rel="noreferrer"
          href={x.official_notification_url}
        >
          Open official website / notification
        </a>
      </div>

      <h2 className="mb-3 mt-6 text-xl font-bold text-ink">
        Eligibility
      </h2>

      <div className="card">
        <ul className="list-disc pl-5 text-sm">
          {x.eligibility_summary.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>

        <h3 className="mt-4 font-semibold">Your eligibility</h3>
        <EligibilityDetail id={x.id} />
      </div>

      <h2 className="mb-3 mt-6 text-xl font-bold text-ink">
        Syllabus
      </h2>

      {x.subjects.length ? (
        <div className="grid gap-3 md:grid-cols-2">
          {x.subjects.map((s) => (
            <div className="card" key={s.subject}>
              <b>{s.subject}</b>
              <Chips items={s.topics} />
            </div>
          ))}
        </div>
      ) : (
        <div className="card text-sm">{x.syllabus}</div>
      )}
    </Page>
  );
}

function EligibilityDetail({ id }) {
  let { d: r, e } = useFetch('/eligibility/' + id);

  if (e) return <p className="mt-2 text-sm text-red-600">{e}</p>;
  if (!r) return <p className="mt-2 text-sm">Loading…</p>;

  return (
    <div className="mt-3 rounded-lg bg-slate-50 p-3">
      <CheckList checks={r.checks} />

      {r.variants.length > 0 && (
        <div className="mt-3 text-sm">
          <b>By post / entry</b>
          <ul className="mt-1 space-y-1">
            {r.variants.map((v) => (
              <li key={v.name}>
                <StatusBadge
                  status={v.status}
                  label={v.name}
                />{' '}
                <span className="text-slate-600">
                  {v.problems.join(' ') || 'All rules pass.'}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {r.rules.length > 0 && (
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer text-slate-600">
            Official rules
          </summary>
          <ul className="mt-1 list-disc pl-5">
            {r.rules.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </details>
      )}

      <p className="mt-2 text-xs text-slate-500">
        {r.source && <>Source: {r.source}. </>}
        {r.source_url && (
          <a className="text-blue-600" href={r.source_url} target="_blank" rel="noreferrer">
            View notification
          </a>
        )}{' '}
        {r.disclaimer}
      </p>
    </div>
  );
}

function Eligibility() {
  let { d: xs, e } = useFetch('/eligibility');
  const [open, setOpen] = useState(null);
  const [filter, setFilter] = useState('');

  const shown = xs?.filter((x) => !filter || x.status === filter);

  return (
    <Page
      title="Eligibility checker"
      sub="Every exam checked against your profile with the rules from its latest official notification."
    >
      {e && <p>{e}</p>}

      <div className="mb-4 flex flex-wrap gap-2">
        {[
          ['', 'All'],
          ['eligible', 'Eligible'],
          ['conditional', 'Conditional'],
          ['incomplete', 'Profile incomplete'],
          ['not_eligible', 'Not eligible'],
        ].map(([value, label]) => (
          <button
            key={value}
            onClick={() => setFilter(value)}
            className={
              'rounded-full px-3 py-1 text-sm ' +
              (filter === value ? 'bg-blue-600 text-white' : 'bg-white ring-1 ring-slate-200')
            }
          >
            {label}
            {xs && ` (${value ? xs.filter((x) => x.status === value).length : xs.length})`}
          </button>
        ))}
      </div>

      {xs?.some((x) => x.status === 'incomplete') && (
        <p className="mb-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
          Some exams need more details.{' '}
          <Link className="text-blue-600" to="/profile">
            Complete your profile
          </Link>{' '}
          for an exact check.
        </p>
      )}

      <div className="space-y-3">
        {shown?.map((x) => (
          <div className="card" key={x.exam_id}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <Link className="font-bold text-blue-600" to={'/exams/' + x.exam_id}>
                  {x.exam}
                </Link>
                <p className="text-sm text-slate-500">{x.organization}</p>
              </div>
              <StatusBadge status={x.status} label={x.label} />
            </div>

            <p className="mt-2 text-sm">{x.summary}</p>

            <button
              className="mt-2 text-sm font-semibold text-blue-600"
              onClick={() => setOpen(open === x.exam_id ? null : x.exam_id)}
            >
              {open === x.exam_id ? 'Hide details' : 'Show all checks'}
            </button>

            {open === x.exam_id && <EligibilityDetail id={x.exam_id} />}
          </div>
        ))}
      </div>
    </Page>
  );
}

function Compare() {
  let { d: xs } = useFetch('/exams');

  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const [r, setR] = useState(null);

  return (
    <Page
      title="Syllabus comparison"
      sub="Subject- and topic-level overlap, plus TF-IDF cosine similarity across the whole exam catalogue."
    >
      <div className="card grid gap-3 md:grid-cols-2">
        {[
          [a, setA, 'First exam'],
          [b, setB, 'Compare with'],
        ].map(([v, set, l]) => (
          <select
            key={l}
            className="input"
            value={v}
            onChange={(e) => set(e.target.value)}
          >
            <option value="">{l}</option>

            {xs?.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        ))}

        <button
          className="btn md:col-span-2"
          disabled={!a || !b || a === b}
          onClick={() =>
            api
              .get(`/similarity/${a}/${b}`)
              .then((x) => setR(x.data))
          }
        >
          Calculate similarity
        </button>

        {r && (
          <div className="md:col-span-2 space-y-4">
            <div className="grid gap-3 md:grid-cols-2">
              <Metric
                label="TF-IDF syllabus similarity"
                value={r.tfidf_similarity + '%'}
              />
              <Metric
                label="Subjects of the second exam already covered"
                value={r.subject_overlap + '%'}
              />
            </div>

            <div className="card overflow-x-auto">
              <h3 className="font-bold">Common subjects</h3>

              {r.subject_comparison.length ? (
                <table className="mt-2 w-full text-left text-sm">
                  <thead className="text-slate-500">
                    <tr>
                      <th className="py-1 pr-3">Subject</th>
                      <th className="py-1 pr-3">Shared topics</th>
                      <th className="py-1">Extra topics to prepare</th>
                    </tr>
                  </thead>
                  <tbody>
                    {r.subject_comparison.map((c) => (
                      <tr className="border-t align-top" key={c.subject}>
                        <td className="py-2 pr-3 font-semibold">
                          {c.subject}
                        </td>
                        <td className="py-2 pr-3">
                          <Chips
                            items={c.shared_topics}
                            tone="bg-green-100 text-green-800"
                          />
                        </td>
                        <td className="py-2">
                          {c.new_topics.length ? (
                            <Chips
                              items={c.new_topics}
                              tone="bg-amber-100 text-amber-900"
                            />
                          ) : (
                            <span className="text-slate-400">None</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p className="mt-2 text-sm">No subjects in common.</p>
              )}
            </div>

            <div className="card">
              <h3 className="font-bold">
                Subjects only in the second exam
              </h3>

              {r.additional_subjects.length ? (
                r.additional_subjects.map((s) => (
                  <div className="mt-3" key={s.subject}>
                    <b className="text-sm">{s.subject}</b>
                    <Chips
                      items={s.topics}
                      tone="bg-amber-100 text-amber-900"
                    />
                  </div>
                ))
              ) : (
                <p className="mt-2 text-sm">
                  None. The first exam covers every subject.
                </p>
              )}
            </div>

            <p className="text-xs text-slate-500">
              {r.semantic_note}
            </p>
          </div>
        )}
      </div>
    </Page>
  );
}

function Recommendations() {
  let { d: xs, e } = useFetch('/recommendations');

  return (
    <Page
      title="Personalised recommendations"
      sub="Ranked from eligibility, target-syllabus similarity, your preparation overlap, and seeded timeline data."
    >
      {e && <p>{e}</p>}

      <div className="space-y-4">
        {xs?.map((x) => (
          <div className="card" key={x.exam.id}>
            <div className="flex items-start justify-between">
              <div>
                <Link
                  className="text-lg font-bold text-blue-600"
                  to={'/exams/' + x.exam.id}
                >
                  {x.exam.name}
                </Link>

                <p className="text-sm text-slate-500">
                  {x.exam.organization}
                </p>
              </div>

              <span className="tag">
                {x.score}% fit
              </span>
            </div>

            <div className="my-3 grid grid-cols-3 gap-2 text-center text-sm">
              <div>
                Eligibility
                <br />
                <StatusBadge
                  status={x.eligibility_status}
                  label={x.eligibility_label}
                />
              </div>

              <div>
                Similarity
                <br />
                <b>{x.similarity}%</b>
              </div>

              <div>
                Preparation
                <br />
                <b>{x.preparation_overlap}%</b>
              </div>
            </div>

            <p className="text-sm">
              <b>Why recommended:</b>
            </p>

            <ul className="list-disc pl-5 text-sm">
              {x.why.map((y) => (
                <li key={y}>{y}</li>
              ))}
            </ul>

            {x.strong_subjects.length > 0 && (
              <div className="mt-2 text-xs">
                <b>Already strong</b>
                <Chips
                  items={x.strong_subjects.map(
                    (g) => `${g.subject} ${g.percentage}%`
                  )}
                  tone="bg-green-100 text-green-800"
                />
              </div>
            )}

            {x.gap_subjects.length > 0 && (
              <div className="mt-2 text-xs">
                <b>Preparation gaps</b>
                <Chips
                  items={x.gap_subjects.map(
                    (g) => `${g.subject} ${g.percentage}%`
                  )}
                  tone="bg-amber-100 text-amber-900"
                />
              </div>
            )}

            <p className="mt-2 text-xs text-slate-500">
              {x.disclaimer}
            </p>
          </div>
        ))}

        {xs?.length === 0 && (
          <div className="card">
            Complete your profile and select a target exam
            to improve recommendations.
          </div>
        )}
      </div>
    </Page>
  );
}

function Preparation() {
  let { d: me } = useFetch('/users/me');
  let { d: saved, setD: setSaved } = useFetch('/preparation');
  let { d: allSubjects } = useFetch('/subjects');

  const [target, setTarget] = useState(null);
  const [rows, setRows] = useState(null);
  const [adding, setAdding] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    if (me?.target_exam_id) {
      api
        .get('/exams/' + me.target_exam_id)
        .then((r) => setTarget(r.data));
    }
  }, [me]);

  // Target-exam subjects first, then any other subjects already saved.
  useEffect(() => {
    if (!me || !saved) return;
    if (me.target_exam_id && !target) return;

    const pct = Object.fromEntries(
      saved.map((x) => [x.subject, x.percentage])
    );
    const names = [
      ...(target?.subjects || []).map((x) => x.subject),
      ...saved.map((x) => x.subject),
    ];

    setRows(
      [...new Set(names)].map((subject) => ({
        subject,
        percentage: pct[subject] ?? 0,
      }))
    );
  }, [me, saved, target]);

  if (!rows) {
    return <Page title="Preparation tracker">Loading…</Page>;
  }

  const topicsOf = Object.fromEntries(
    (target?.subjects || []).map((x) => [x.subject, x.topics])
  );
  const inTarget = (subject) => subject in topicsOf;
  const examCount = Object.fromEntries(
    (allSubjects || []).map((x) => [x.subject, x.exam_count])
  );
  const addable = (allSubjects || []).filter(
    (x) => !rows.some((r) => r.subject === x.subject)
  );

  function setPct(i, value) {
    const n = [...rows];
    n[i] = {
      ...n[i],
      percentage: Math.max(0, Math.min(100, Number(value) || 0)),
    };
    setRows(n);
    setMsg('');
  }

  function save() {
    setErr('');
    api
      .put('/preparation', rows)
      .then((r) => {
        setSaved(r.data);
        setMsg('Preparation saved. Recommendations now use it.');
      })
      .catch((x) =>
        setErr(x.response?.data?.detail || 'Could not save.')
      );
  }

  const average = rows.length
    ? Math.round(
        rows.reduce((sum, x) => sum + x.percentage, 0) / rows.length
      )
    : 0;

  return (
    <Page
      title="Preparation tracker"
      sub="Rate how prepared you are in each subject. The same subject names are used in every exam's syllabus, so this also counts towards other exams."
    >
      {target ? (
        <p className="mb-4 rounded-lg bg-blue-50 p-3 text-sm">
          Showing the {target.subjects.length} subjects of your target
          exam, <b>{target.name}</b>. Overall: <b>{average}%</b>.
        </p>
      ) : (
        <p className="mb-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
          Choose a target exam on your{' '}
          <Link className="text-blue-600" to="/profile">
            profile
          </Link>{' '}
          to load its syllabus subjects here. You can still add
          subjects below.
        </p>
      )}

      {rows.length > 0 && (
        <div className="card mb-4">
          <div style={{ height: rows.length * 30 + 40 }}>
            <ResponsiveContainer>
              <BarChart data={rows} layout="vertical" margin={{ left: 10 }}>
                <XAxis type="number" domain={[0, 100]} />
                <YAxis
                  type="category"
                  dataKey="subject"
                  width={220}
                  tick={{ fontSize: 12 }}
                />
                <Tooltip />
                <Bar
                  dataKey="percentage"
                  fill="#2563eb"
                  radius={[0, 5, 5, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      <div className="space-y-3">
        {rows.map((x, i) => (
          <div className="card" key={x.subject}>
            <div className="flex flex-wrap items-center gap-3">
              <div className="min-w-[200px] flex-1">
                <b>{x.subject}</b>
                <p className="text-xs text-slate-500">
                  {inTarget(x.subject) ? 'In your target exam · ' : ''}
                  Tested in {examCount[x.subject] ?? '?'} exams
                </p>
              </div>

              <input
                type="range"
                min="0"
                max="100"
                step="5"
                value={x.percentage}
                onChange={(e) => setPct(i, e.target.value)}
                className="w-40"
                aria-label={x.subject + ' preparation'}
              />

              <input
                className="input w-20"
                type="number"
                min="0"
                max="100"
                value={x.percentage}
                onChange={(e) => setPct(i, e.target.value)}
              />
              <span className="text-sm">%</span>

              {!inTarget(x.subject) && (
                <button
                  className="text-sm text-red-600"
                  onClick={() =>
                    setRows(rows.filter((_, j) => j !== i))
                  }
                >
                  Remove
                </button>
              )}
            </div>

            {topicsOf[x.subject]?.length > 0 && (
              <details className="mt-2 text-sm">
                <summary className="cursor-pointer text-slate-600">
                  {topicsOf[x.subject].length} topics
                </summary>
                <Chips items={topicsOf[x.subject]} />
              </details>
            )}
          </div>
        ))}
      </div>

      <div className="card mt-4 flex flex-wrap gap-2">
        <select
          className="input flex-1"
          value={adding}
          onChange={(e) => setAdding(e.target.value)}
        >
          <option value="">Add another subject…</option>
          {addable.map((x) => (
            <option key={x.subject} value={x.subject}>
              {x.subject} ({x.exam_count} exams)
            </option>
          ))}
        </select>

        <button
          className="btn whitespace-nowrap"
          disabled={!adding}
          onClick={() => {
            setRows([...rows, { subject: adding, percentage: 0 }]);
            setAdding('');
          }}
        >
          Add
        </button>
      </div>

      <div className="mt-4">
        <button className="btn" onClick={save}>
          Save preparation
        </button>

        <span className="ml-2 text-sm text-green-600">{msg}</span>
        <span className="ml-2 text-sm text-red-600">{err}</span>
      </div>
    </Page>
  );
}

function Applications() {
  let { d: apps, setD } = useFetch('/applications');
  let { d: xs } = useFetch('/exams');

  const [id, setId] = useState('');

  function add() {
    api
      .post('/applications', {
        exam_id: +id,
        status: 'Interested',
      })
      .then(() =>
        api.get('/applications').then((r) => setD(r.data))
      );
  }

  function upd(a, status) {
    api
      .post('/applications', {
        exam_id: a.exam.id,
        status,
      })
      .then(() =>
        setD(
          apps.map((x) =>
            x.id === a.id
              ? { ...x, status }
              : x
          )
        )
      );
  }

  return (
    <Page
      title="Application tracker"
      sub="Manage your opportunity pipeline."
    >
      <div className="card mb-5 flex gap-2">
        <select
          className="input"
          value={id}
          onChange={(e) => setId(e.target.value)}
        >
          <option value="">Add an exam</option>

          {xs?.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
            </option>
          ))}
        </select>

        <button
          className="btn whitespace-nowrap"
          disabled={!id}
          onClick={add}
        >
          Track
        </button>
      </div>

      <div className="space-y-3">
        {apps?.map((a) => (
          <div
            className="card flex flex-wrap items-center justify-between gap-3"
            key={a.id}
          >
            <div>
              <b>{a.exam.name}</b>

              <p className="text-sm text-slate-500">
                {a.exam.organization}
              </p>
            </div>

            <select
              className="input w-44"
              value={a.status}
              onChange={(e) => upd(a, e.target.value)}
            >
              {status.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </div>
        ))}

        {apps?.length === 0 && (
          <div className="card">
            No applications tracked yet.
          </div>
        )}
      </div>
    </Page>
  );
}

function Notifications() {
  let { d: xs } = useFetch('/notifications');

  return (
    <Page
      title="Notifications"
      sub="Deadline notices"
    >
      <div className="space-y-3">
        {xs?.map((x, i) => (
          <div className="card" key={i}>
            <b>{x.title}</b>
            <p className="text-sm">{x.message}</p>
          </div>
        ))}
      </div>
    </Page>
  );
}

const ADMIN_FIELDS = [
  ['name', 'Name', 'text', true],
  ['organization', 'Organization', 'text', true],
  ['description', 'Description', 'textarea', true],
  ['qualification', 'Qualification', 'text'],
  ['vacancies', 'Vacancies', 'text'],
  ['min_age', 'Minimum age', 'number'],
  ['max_age', 'Maximum age', 'number'],
  ['selection_process', 'Selection process', 'text'],
  ['official_notification_url', 'Official website / notification URL', 'text'],
  ['cycle', 'Cycle (e.g. CSE 2027)', 'text'],
  ['date_status', 'Date source', 'status'],
  ['application_start', 'Applications open', 'date'],
  ['application_end', 'Applications close', 'date'],
  ['exam_date', 'Exam date', 'date'],
  ['date_source_url', 'Date source URL', 'text'],
];

function Admin() {
  let { d: xs, setD } = useFetch('/exams');

  const [edit, setEdit] = useState(null);
  const [msg, setMsg] = useState('');

  let blank = {
    name: '',
    organization: '',
    description: '',
    qualification: 'Bachelor degree',
    min_age: 21,
    max_age: 30,
    date_status: 'not announced',
    syllabus_text: '',
  };

  function open(x) {
    setMsg('');
    setEdit(
      x
        ? {
            ...x,
            syllabus_text: subjectsToText(x.subjects),
            rules_text: x.eligibility_rules
              ? JSON.stringify(x.eligibility_rules, null, 2)
              : '',
          }
        : blank
    );
  }

  function save(e) {
    e.preventDefault();

    let data = { ...edit, subjects: textToSubjects(edit.syllabus_text) };
    delete data.syllabus_text;
    delete data.rules_text;

    try {
      data.eligibility_rules = edit.rules_text?.trim()
        ? JSON.parse(edit.rules_text)
        : null;
    } catch {
      setMsg('Eligibility rules are not valid JSON.');
      return;
    }

    if (!data.subjects.length && !data.syllabus) {
      setMsg('Add at least one syllabus subject.');
      return;
    }

    [
      'application_start',
      'application_end',
      'exam_date',
      'verified_on',
      'cycle',
      'date_source_url',
    ].forEach((k) => {
      if (!data[k]) data[k] = null;
    });

    ['min_age', 'max_age'].forEach((k) => {
      data[k] = Number(data[k]);
    });

    let p = data.id
      ? api.put('/admin/exams/' + data.id, data)
      : api.post('/admin/exams', data);

    p.then(() => {
      setEdit(null);
      setMsg('Exam saved.');

      api.get('/exams').then((r) => setD(r.data));
    }).catch((x) => {
      const detail = x.response?.data?.detail;
      setMsg(
        typeof detail === 'string'
          ? detail
          : 'Save failed. Check the required fields.'
      );
    });
  }

  let field = ([k, label, type, required]) => (
    <label
      key={k}
      className={
        type === 'textarea' ? 'md:col-span-2 text-sm' : 'text-sm'
      }
    >
      {label}

      {type === 'textarea' ? (
        <textarea
          className="input mt-1"
          rows="2"
          required={required}
          value={edit[k] ?? ''}
          onChange={(e) => setEdit({ ...edit, [k]: e.target.value })}
        />
      ) : type === 'status' ? (
        <select
          className="input mt-1"
          value={edit[k] || 'not announced'}
          onChange={(e) => setEdit({ ...edit, [k]: e.target.value })}
        >
          {DATE_STATUSES.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      ) : (
        <input
          className="input mt-1"
          required={required}
          type={type}
          value={edit[k] ?? ''}
          onChange={(e) => setEdit({ ...edit, [k]: e.target.value })}
        />
      )}
    </label>
  );

  return (
    <Page
      title="Admin exam management"
      sub="Create, update or remove exams, their dates and their syllabus."
    >
      <button className="btn mb-4" onClick={() => open(null)}>
        Add exam
      </button>

      {msg && <span className="ml-3 text-sm">{msg}</span>}

      {edit && (
        <form
          onSubmit={save}
          className="card mb-5 grid gap-3 md:grid-cols-2"
        >
          {ADMIN_FIELDS.map(field)}

          <label className="md:col-span-2 text-sm">
            Syllabus: one subject per line, as{' '}
            <code>Subject: topic, topic, topic</code>. Reuse existing
            subject names (for example Quantitative Aptitude, Indian
            Polity) so students' preparation links to this exam.
            <textarea
              className="input mt-1 font-mono text-xs"
              rows="10"
              value={edit.syllabus_text}
              onChange={(e) =>
                setEdit({ ...edit, syllabus_text: e.target.value })
              }
            />
          </label>

          <label className="md:col-span-2 text-sm">
            Eligibility rules (JSON). Leave empty to use the age and
            qualification fields above. Fields: age (cutoff "MM-DD", min,
            max, max_inclusive, relaxation), qualification (min_level,
            degrees, specializations, class12_stream, min_percentage,
            final_year_allowed), attempts, genders, marital_status,
            variants, other_requirements.
            <textarea
              className="input mt-1 font-mono text-xs"
              rows="10"
              value={edit.rules_text || ''}
              onChange={(e) => setEdit({ ...edit, rules_text: e.target.value })}
            />
          </label>

          <button className="btn">Save</button>

          <button type="button" onClick={() => setEdit(null)}>
            Cancel
          </button>
        </form>
      )}

      <div className="space-y-2">
        {xs?.map((x) => (
          <div className="card flex justify-between gap-3" key={x.id}>
            <span>
              {x.name}
              <span className="ml-2 text-xs text-slate-500">
                {x.subjects.length} subjects · {dateBadge(x)[0]}
              </span>
            </span>

            <span className="whitespace-nowrap">
              <button className="text-blue-600" onClick={() => open(x)}>
                Edit
              </button>

              <button
                className="ml-3 text-red-600"
                onClick={() => {
                  if (confirm('Delete this exam?')) {
                    api
                      .delete('/admin/exams/' + x.id)
                      .then(() =>
                        setD(xs.filter((q) => q.id !== x.id))
                      );
                  }
                }}
              >
                Delete
              </button>
            </span>
          </div>
        ))}
      </div>
    </Page>
  );
}

function App() {
  return (
    <BrowserRouter>
      <Layout>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/login" element={<Auth />} />
          <Route
            path="/register"
            element={<Auth register />}
          />
          <Route
            path="/dashboard"
            element={<Dashboard />}
          />
          <Route
            path="/profile"
            element={<Profile />}
          />
          <Route path="/exams" element={<Exams />} />
          <Route
            path="/exams/:id"
            element={<ExamDetail />}
          />
          <Route
            path="/eligibility"
            element={<Eligibility />}
          />
          <Route
            path="/compare"
            element={<Compare />}
          />
          <Route
            path="/recommendations"
            element={<Recommendations />}
          />
          <Route
            path="/preparation"
            element={<Preparation />}
          />
          <Route
            path="/applications"
            element={<Applications />}
          />
          <Route
            path="/notifications"
            element={<Notifications />}
          />
          <Route
            path="/admin"
            element={<Admin />}
          />
        </Routes>
      </Layout>
    </BrowserRouter>
  );
}

createRoot(
  document.getElementById('root')
).render(<App />);
