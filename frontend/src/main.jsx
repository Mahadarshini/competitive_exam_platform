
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
              Similarity {x.similarity}% ·
              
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

function Profile() {
  let { d: me, setD } = useFetch('/users/me');
  let { d: exams } = useFetch('/exams');

  const [msg, setMsg] = useState('');

  if (!me || !exams) {
    return <Page title="Profile">Loading…</Page>;
  }

  let graduate = [
    'Bachelor degree',
    'Master degree',
    'Professional degree',
  ].includes(me.qualification);

  let targetOptions = exams.filter(
    (x) =>
      me.age &&
      me.qualification &&
      x.min_age <= Number(me.age) &&
      Number(me.age) <= x.max_age &&
      ({
        '10th pass': 1,
        '12th pass': 2,
        Diploma: 2,
        'Bachelor degree': 3,
        'Master degree': 4,
        'Professional degree': 4,
      }[me.qualification] || 0) >=
        (x.qualification.includes('10th')
          ? 1
          : x.qualification.includes('12th')
            ? 2
            : 3)
  );

  function save(e) {
    e.preventDefault();

    api
      .put('/users/me', me)
      .then((r) => {
        setD(r.data);
        setMsg(
          'Saved. You can now choose from matching target exams.'
        );
      })
      .catch(() => setMsg('Could not save.'));
  }

  let select = (label, key, options) => (
    <label className="text-sm" key={key}>
      {label}

      <select
        required={
          key === 'qualification' ||
          (key === 'degree' && graduate)
        }
        className="input mt-1"
        value={me[key] || ''}
        onChange={(e) =>
          setD({
            ...me,
            [key]: e.target.value,
          })
        }
      >
        <option value="">
          Select {label.toLowerCase()}
        </option>

        {options.map((x) => (
          <option key={x} value={x}>
            {x}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <Page
      title="Your profile"
      sub="Choose your details first. Target exams are filtered using stored age and qualification requirements."
    >
      <form
        onSubmit={save}
        className="card grid gap-3 md:grid-cols-2"
      >
        <label className="text-sm">
          Name

          <input
            className="input mt-1"
            required
            value={me.name || ''}
            onChange={(e) =>
              setD({
                ...me,
                name: e.target.value,
              })
            }
          />
        </label>

        <label className="text-sm">
          Age

          <input
            className="input mt-1"
            required
            type="number"
            min="16"
            max="60"
            value={me.age || ''}
            onChange={(e) =>
              setD({
                ...me,
                age: e.target.value
                  ? Number(e.target.value)
                  : null,
              })
            }
          />
        </label>

        {select('Highest qualification', 'qualification', [
          '10th pass',
          '12th pass',
          'Diploma',
          'Bachelor degree',
          'Master degree',
          'Professional degree',
        ])}

        {graduate &&
          select('Degree', 'degree', [
            'BA',
            'BSc',
            'BCom',
            'BBA',
            'BCA',
            'BE',
            'BTech',
            'MBBS',
            'LLB',
            'MBA',
            'MSc',
            'MCom',
            'MA',
            'Other',
          ])}

        {graduate &&
          select('Specialization', 'specialization', [
            'General',
            'Commerce',
            'Science',
            'Arts/Humanities',
            'Computer Science/IT',
            'Engineering',
            'Finance/Management',
            'Economics',
            'Law',
            'Medical',
            'Agriculture',
            'Other',
          ])}

        {graduate && (
          <label className="text-sm">
            Graduation year

            <select
              className="input mt-1"
              value={me.graduation_year || ''}
              onChange={(e) =>
                setD({
                  ...me,
                  graduation_year: e.target.value
                    ? Number(e.target.value)
                    : null,
                })
              }
            >
              <option value="">Select year</option>

              {Array.from(
                { length: 16 },
                (_, i) => 2026 - i
              ).map((y) => (
                <option key={y}>{y}</option>
              ))}
            </select>
          </label>
        )}

        {select('State / UT', 'state', [
          'Andhra Pradesh',
          'Assam',
          'Bihar',
          'Delhi',
          'Gujarat',
          'Karnataka',
          'Kerala',
          'Madhya Pradesh',
          'Maharashtra',
          'Rajasthan',
          'Tamil Nadu',
          'Telangana',
          'Uttar Pradesh',
          'West Bengal',
          'Other',
        ])}

        <label className="text-sm">
          Target exam (matching baseline)

          <select
            className="input mt-1"
            value={me.target_exam_id || ''}
            onChange={(e) =>
              setD({
                ...me,
                target_exam_id: e.target.value
                  ? +e.target.value
                  : null,
              })
            }
          >
            <option value="">
              Complete age and qualification first
            </option>

            {targetOptions.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>

          <span className="mt-1 block text-xs text-slate-500">
            {targetOptions.length} exams match your stored
            age and qualification baseline. A 12th-pass
            profile will not show graduate-only exams.
          </span>
        </label>

        <div className="md:col-span-2">
          <button className="btn">
            Save profile
          </button>

          <span className="text-sm text-green-600">
            {msg}
          </span>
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
      sub="All dates and vacancies below are seed/sample data—always consult the official notification."
    >
      <input
        className="input mb-4"
        placeholder="Search exams"
        onChange={(e) => setQ(e.target.value)}
      />

      {e && <p>{e}</p>}

      <div className="grid gap-4 md:grid-cols-2">
        {xs?.map((x) => (
          <div className="card" key={x.id}>
            <h3 className="font-bold">{x.name}</h3>

            <p className="text-sm text-slate-500">
              {x.organization}
            </p>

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
        ))}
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

        <p>
          <b>Syllabus:</b> {x.syllabus}
        </p>

        <p>
          <b>Dates:</b> Apply {x.application_start || 'TBA'}
          {' to '}
          {x.application_end || 'TBA'}
          {' · Exam '}
          {x.exam_date || 'TBA'}
        </p>

        <a
          className="text-blue-600"
          target="_blank"
          rel="noreferrer"
          href={x.official_notification_url}
        >
          Open official website / notification
        </a>
      </div>
    </Page>
  );
}

function Eligibility() {
  let { d: xs } = useFetch('/exams');

  const [id, setId] = useState('');
  const [r, setR] = useState(null);

  return (
    <Page
      title="Eligibility checker"
      sub="Rule-based screening from your stored profile—not a substitute for the official notification."
    >
      <div className="card">
        <select
          className="input"
          value={id}
          onChange={(e) => setId(e.target.value)}
        >
          <option value="">Select an exam</option>

          {xs?.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
            </option>
          ))}
        </select>

        <button
          disabled={!id}
          className="btn mt-3"
          onClick={() =>
            api
              .get('/eligibility/' + id)
              .then((x) => setR(x.data))
          }
        >
          Check eligibility
        </button>

        {r && (
          <div className="mt-4 rounded-lg bg-slate-50 p-4">
            <b
              className={
                r.potentially_eligible
                  ? 'text-green-700'
                  : 'text-amber-700'
              }
            >
              {r.potentially_eligible
                ? 'Potentially Eligible'
                : 'Does Not Match Stored Requirements'}
            </b>

            <p className="text-sm">
              {r.issues.join(', ') ||
                'Your saved profile matches the stored age and qualification baseline.'}
            </p>

            <p className="mt-2 text-xs text-slate-500">
              {r.disclaimer}
            </p>
          </div>
        )}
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
      sub="similarity calculated from stored syllabus"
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
          <div className="md:col-span-2 rounded-xl bg-blue-50 p-4">
            <b>
              TF-IDF similarity: {r.tfidf_similarity}%
            </b>

            <p className="mt-2 text-sm">
              <b>Common subjects/topics:</b>{' '}
              {r.common_subjects.join(', ') ||
                'No direct phrase overlap'}
            </p>

            <p className="text-sm">
              <b>Requires preparation:</b>{' '}
              {r.additional_topics.join(', ') ||
                'None identified'}
            </p>

            <p className="mt-2 text-xs">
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
                <b>
                  {x.potentially_eligible ? 'Yes' : 'Review'}
                </b>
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
  let { d: items, setD } = useFetch('/preparation');

  const [msg, setMsg] = useState('');

  let defaults = [
    'Quantitative Aptitude',
    'Reasoning',
    'English',
    'Finance',
    'Current Affairs',
  ];

  let rows = items?.length
    ? items
    : defaults.map((subject) => ({
        subject,
        percentage: 0,
      }));

  function save() {
    api.put('/preparation', rows).then((r) => {
      setD(r.data);
      setMsg('Preparation saved.');
    });
  }

  return (
    <Page
      title="Preparation dashboard"
      sub="Record your confidence/progress by subject."
    >
      <div className="card">
        <div className="h-64">
          {items && (
            <ResponsiveContainer>
              <BarChart data={rows}>
                <XAxis dataKey="subject" hide />
                <YAxis domain={[0, 100]} />
                <Tooltip />
                <Bar
                  dataKey="percentage"
                  fill="#2563eb"
                  radius={[5, 5, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          {rows.map((x, i) => (
            <label
              key={i}
              className="text-sm"
            >
              Subject

              <input
                className="input mt-1"
                value={x.subject}
                onChange={(e) => {
                  let n = [...rows];
                  n[i] = {
                    ...x,
                    subject: e.target.value,
                  };
                  setD(n);
                }}
              />

              Progress %

              <input
                className="input mt-1"
                type="number"
                min="0"
                max="100"
                value={x.percentage}
                onChange={(e) => {
                  let n = [...rows];
                  n[i] = {
                    ...x,
                    percentage: +e.target.value,
                  };
                  setD(n);
                }}
              />
            </label>
          ))}
        </div>

        <button
          className="btn mt-4"
          onClick={save}
        >
          Save preparation
        </button>

        <span className="ml-2 text-sm text-green-600">
          {msg}
        </span>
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

function Admin() {
  let { d: xs, setD } = useFetch('/exams');

  const [edit, setEdit] = useState(null);
  const [msg, setMsg] = useState('');

  let blank = {
    name: '',
    organization: '',
    description: '',
    syllabus: '',
    qualification: 'Bachelor degree',
    min_age: 21,
    max_age: 30,
  };

  function save(e) {
    e.preventDefault();

    let data = { ...edit };

    [
      'application_start',
      'application_end',
      'exam_date',
    ].forEach((k) => {
      if (!data[k]) data[k] = null;
    });

    let p = data.id
      ? api.put('/admin/exams/' + data.id, data)
      : api.post('/admin/exams', data);

    p.then(() => {
      setEdit(null);
      setMsg('Exam saved.');

      api.get('/exams').then((r) => setD(r.data));
    }).catch((x) =>
      setMsg(
        x.response?.data?.detail || 'Save failed'
      )
    );
  }

  return (
    <Page
      title="Admin exam management"
      sub="Create, update, or remove stored sample exam records."
    >
      <button
        className="btn mb-4"
        onClick={() => setEdit(blank)}
      >
        Add exam
      </button>

      {msg && (
        <span className="ml-3 text-sm">
          {msg}
        </span>
      )}

      {edit && (
        <form
          onSubmit={save}
          className="card mb-5 grid gap-3 md:grid-cols-2"
        >
          {Object.entries(edit)
            .filter(
              ([k]) =>
                ![
                  'id',
                  'official_notification_url',
                  'official_application_url',
                  'vacancies',
                  'requirements',
                  'salary',
                  'selection_process',
                ].includes(k)
            )
            .map(([k, v]) => (
              <label
                key={k}
                className={
                  k === 'description' || k === 'syllabus'
                    ? 'md:col-span-2 text-sm'
                    : 'text-sm'
                }
              >
                {k.replaceAll('_', ' ')}

                <input
                  className="input mt-1"
                  required={[
                    'name',
                    'organization',
                    'description',
                    'syllabus',
                  ].includes(k)}
                  type={
                    k.includes('date')
                      ? 'date'
                      : typeof v === 'number'
                        ? 'number'
                        : 'text'
                  }
                  value={v ?? ''}
                  onChange={(e) =>
                    setEdit({
                      ...edit,
                      [k]: e.target.value,
                    })
                  }
                />
              </label>
            ))}

          <button className="btn">
            Save
          </button>

          <button
            type="button"
            onClick={() => setEdit(null)}
          >
            Cancel
          </button>
        </form>
      )}

      <div className="space-y-2">
        {xs?.map((x) => (
          <div
            className="card flex justify-between"
            key={x.id}
          >
            <span>{x.name}</span>

            <span>
              <button
                className="text-blue-600"
                onClick={() => setEdit(x)}
              >
                Edit
              </button>

              <button
                className="ml-3 text-red-600"
                onClick={() => {
                  if (confirm('Delete this exam?')) {
                    api
                      .delete('/admin/exams/' + x.id)
                      .then(() =>
                        setD(
                          xs.filter((q) => q.id !== x.id)
                        )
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
