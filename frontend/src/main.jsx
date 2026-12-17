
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
      x ? { ...x, syllabus_text: subjectsToText(x.subjects) } : blank
    );
  }

  function save(e) {
    e.preventDefault();

    let data = { ...edit, subjects: textToSubjects(edit.syllabus_text) };
    delete data.syllabus_text;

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
