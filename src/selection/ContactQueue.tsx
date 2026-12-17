import { useMemo, useState } from 'react';
import { ArrowRight, ChevronRight, Mail, Undo2 } from 'lucide-react';
import { Button, Card, Empty, type Notify } from '@/components/admin/ui';
import { Badges, StatusPill } from './bits';
import BulkEmail from './BulkEmail';
import ContactBox, { type Asked } from './ContactBox';
import { CONTACTABLE, SignedOut, statusLabel, teamLabel, type Activity, type Application, type Call, type Login, type Settings, type Status } from './api';

// Steps through selected applicants who haven't been messaged yet, one at a time.
export default function ContactQueue({
  apps,
  login,
  leadName,
  settings,
  call,
  notify,
  replace,
  asked,
  setAsked,
  openDetail,
}: {
  apps: Application[];
  login: Login;
  leadName: string;
  settings: Settings;
  call: Call;
  notify: Notify;
  replace: (id: string, change: Partial<Application>) => void;
  asked: Asked;
  setAsked: (a: Asked) => void;
  openDetail: (id: string) => void;
}) {
  const [status, setStatus] = useState<Status>('shortlisted');
  const [skipped, setSkipped] = useState<string[]>([]);
  const [last, setLast] = useState<{ app: Application; entry: Activity } | null>(null);
  // A fixed copy of who gets the bulk email, so the list doesn't shift while sending.
  const [bulk, setBulk] = useState<Application[] | null>(null);
  // Ticked shortlisted applicants for moving to Interview (null = the panel is closed).
  const [moving, setMoving] = useState<string[] | null>(null);
  const [moveBusy, setMoveBusy] = useState(false);
  const shortlisted = useMemo(
    () => apps.filter((a) => a.status === 'shortlisted').sort((a, b) => (b.score ?? -1) - (a.score ?? -1)),
    [apps],
  );

  const moveToInterview = async () => {
    if (!moving?.length) return;
    if (!window.confirm(`Move ${moving.length} to Interview? You can then message them from the Interview tab.`)) return;
    setMoveBusy(true);
    try {
      const { applications } = await call<{ applications: Application[] }>('applications/move', {
        body: { from: 'shortlisted', to: 'interview', ids: moving, by: leadName },
      });
      for (const a of applications) replace(a.id, a);
      notify(`${applications.length} moved to Interview.`);
      setMoving(null);
      setStatus('interview');
      setSkipped([]);
    } catch (err) {
      if (!(err instanceof SignedOut)) notify((err as Error).message, false);
    } finally {
      setMoveBusy(false);
    }
  };

  const waiting = useMemo(
    () => apps.filter((a) => a.status === status && !a.contacted).sort((a, b) => (b.score ?? -1) - (a.score ?? -1)),
    [apps, status],
  );
  const queue = waiting.filter((a) => !skipped.includes(a.id));
  const current = queue[0];

  const undo = async () => {
    if (!last) return;
    try {
      const contact = await call<Partial<Application>>(`activity/${last.entry.id}/undo`, { body: {} });
      replace(last.app.id, contact);
      setLast(null);
    } catch (err) {
      if (!(err instanceof SignedOut)) notify((err as Error).message, false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
        {CONTACTABLE.map((s) => {
          const n = apps.filter((a) => a.status === s && !a.contacted).length;
          return (
            <button
              key={s}
              type="button"
              onClick={() => {
                setStatus(s);
                setSkipped([]);
                setBulk(null);
                setMoving(null);
              }}
              className={`h-10 flex-shrink-0 rounded-full px-4 text-sm font-semibold ${status === s ? 'bg-[#0B1F3F] text-white' : 'border border-slate-300 bg-white text-slate-600'}`}
            >
              {statusLabel(s)}: {n} to message
            </button>
          );
        })}
      </div>

      {status === 'shortlisted' && !bulk && shortlisted.length > 0 && !moving && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-violet-200 bg-violet-50 p-3">
          <span className="text-sm text-slate-700">Ready to invite them to interview? Move them to Interview first, then send the interview message from there.</span>
          <button type="button" onClick={() => setMoving(shortlisted.map((a) => a.id))} className="flex h-10 items-center gap-2 rounded-xl bg-violet-700 px-4 text-sm font-semibold text-white">
            Move to Interview <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      )}

      {moving && (
        <Card className="space-y-3">
          <div>
            <h3 className="font-bold text-[#0B1F3F]">Move to Interview</h3>
            <p className="text-sm text-slate-600">Untick anyone who isn't going to interview. Nobody is messaged yet.</p>
          </div>
          <div className="flex gap-3 text-sm">
            <button type="button" className="font-semibold text-[#E8481C] underline" onClick={() => setMoving(shortlisted.map((a) => a.id))}>Tick all</button>
            <button type="button" className="font-semibold text-[#E8481C] underline" onClick={() => setMoving([])}>Untick all</button>
          </div>
          <ul className="max-h-80 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200">
            {shortlisted.map((a) => (
              <li key={a.id}>
                <label className="flex cursor-pointer items-center gap-3 px-3 py-2 text-sm">
                  <input
                    type="checkbox"
                    className="h-5 w-5 flex-shrink-0"
                    checked={moving.includes(a.id)}
                    onChange={(e) => setMoving(e.target.checked ? [...moving, a.id] : moving.filter((id) => id !== a.id))}
                  />
                  <span className="min-w-0 flex-1 truncate font-medium text-[#0B1F3F]">{a.applicant_name}</span>
                  <span className="flex-shrink-0 text-slate-500">{teamLabel(a.team)}{a.score !== null ? ` · ${a.score}/100` : ''}</span>
                </label>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-2">
            <Button onClick={moveToInterview} disabled={moveBusy || !moving.length}>
              {moveBusy ? 'Moving...' : `Move ${moving.length} to Interview`}
            </Button>
            <Button variant="outline" onClick={() => setMoving(null)} disabled={moveBusy}>Cancel</Button>
          </div>
        </Card>
      )}

      {!bulk && !moving && waiting.some((a) => a.applicant_email) && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3">
          <span className="text-sm text-slate-600">Message everyone at once instead of one by one:</span>
          <button type="button" onClick={() => setBulk(waiting)} className="flex h-10 items-center gap-2 rounded-xl bg-[#0B1F3F] px-4 text-sm font-semibold text-white">
            <Mail className="h-4 w-4" /> Email all {waiting.filter((a) => a.applicant_email).length}
          </button>
        </div>
      )}

      {bulk && (
        <BulkEmail
          apps={bulk}
          status={status}
          login={login}
          leadName={leadName}
          settings={settings}
          call={call}
          notify={notify}
          replace={replace}
          asked={asked}
          setAsked={setAsked}
          onClose={() => setBulk(null)}
        />
      )}

      {last && (
        <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-800 px-3 py-2 text-sm text-white">
          <span className="min-w-0 truncate">
            {last.app.applicant_name}: {last.entry.channel === 'email' ? 'email sent' : 'message opened'}
          </span>
          {last.entry.channel !== 'email' && (
            <button type="button" onClick={undo} className="flex flex-shrink-0 items-center gap-1 font-semibold underline">
              <Undo2 className="h-4 w-4" /> Not sent? Undo
            </button>
          )}
        </div>
      )}

      {bulk || moving ? null : !current ? (
        <Card>
          <Empty>
            {skipped.length ? (
              <>
                {skipped.length} skipped.{' '}
                <button type="button" className="font-semibold text-[#E8481C] underline" onClick={() => setSkipped([])}>Go through them again</button>
              </>
            ) : !apps.some((a) => a.status === status) ? (
              status === 'interview' ? (
                <>
                  Nobody is at Interview yet. Open the <strong>Shortlisted</strong> tab and tap <strong>Move to Interview</strong>.
                </>
              ) : (
                `Nobody is ${statusLabel(status).toLowerCase()} yet.`
              )
            ) : (
              `Everyone ${statusLabel(status).toLowerCase()} here has been messaged.`
            )}
          </Empty>
        </Card>
      ) : (
        <Card className="space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{queue.length} left</p>
              <h2 className="break-words text-xl font-extrabold text-[#0B1F3F]">{current.applicant_name}</h2>
              <p className="break-all text-sm text-slate-500">{teamLabel(current.team)} · {current.phone || 'no phone'} · {current.applicant_email || 'no email'}</p>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <StatusPill status={current.status} />
                {current.score !== null && <span className="text-sm font-bold">{current.score}/100</span>}
                <Badges app={current} />
              </div>
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={() => openDetail(current.id)} className="h-10 rounded-xl px-3 text-sm font-semibold text-[#E8481C] underline">Profile</button>
              <button type="button" onClick={() => setSkipped((s) => [...s, current.id])} className="flex h-10 items-center gap-1 rounded-xl border border-slate-300 px-3 text-sm font-semibold text-slate-600">
                Skip <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
          <ContactBox
            app={current}
            settings={settings}
            leadName={leadName}
            leadTeam={login.label}
            call={call}
            notify={notify}
            asked={asked}
            setAsked={setAsked}
            onContacted={(contact, entry) => {
              setLast({ app: current, entry });
              replace(current.id, contact);
            }}
          />
        </Card>
      )}
    </div>
  );
}
