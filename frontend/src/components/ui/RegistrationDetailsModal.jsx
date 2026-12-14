import Modal from './Modal';
import Badge from './Badge';

const formatYearLabel = (yr) => {
  const n = Number(yr);
  if (n === 1) return '1st Year';
  if (n === 2) return '2nd Year';
  if (n === 3) return '3rd Year';
  if (n === 4) return '4th Year';
  return yr ? `Year ${yr}` : '—';
};

const renderCustomEntries = (responses = {}, configuredFields = []) => {
  const entries = Object.entries(responses || {}).filter(([, val]) => val !== '' && val !== null && val !== undefined);
  if (entries.length === 0) return null;

  const labelByKey = new Map(configuredFields.map((f) => [f.key, f.label]));

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 mt-2 border-t border-slate-200/10">
      {entries.map(([key, val]) => (
        <div key={key} className="text-xs">
          <span className="text-slate-400 font-semibold">{labelByKey.get(key) || key}: </span>
          <span className="text-slate-700 dark:text-slate-200 break-all">{String(val)}</span>
        </div>
      ))}
    </div>
  );
};

const RegistrationDetailsModal = ({ registration, onClose }) => {
  if (!registration) return null;

  const members = Array.isArray(registration.teamMembers) ? registration.teamMembers : [];
  const isTeam = Boolean(registration.teamName) || members.length > 0;
  const configuredFields = registration.eventId?.studentFields?.customFields || [];

  const allParticipants = [
    {
      role: isTeam ? 'Team Leader' : 'Participant',
      name: registration.name || registration.userId?.name || '',
      rollNo: registration.rollNo || registration.userId?.rollNo || '',
      branch: registration.branch || registration.userId?.department || '',
      year: registration.year ?? registration.userId?.year ?? null,
      email: registration.email || registration.userId?.email || '',
      phone: registration.phone || '',
      customResponses: registration.customResponses || {},
    },
    ...members.map((m, idx) =>
      typeof m === 'string'
        ? {
            role: `Member ${idx + 2}`,
            name: m,
            rollNo: '—',
            branch: '—',
            year: null,
            email: '—',
            phone: '—',
            customResponses: {},
          }
        : {
            role: `Member ${idx + 2}`,
            name: m?.name || '',
            rollNo: m?.rollNo || '—',
            branch: m?.branch || '—',
            year: m?.year ?? null,
            email: m?.email || '—',
            phone: m?.phone || '—',
            customResponses: m?.customResponses || {},
          }
    ),
  ];

  return (
    <Modal
      isOpen={Boolean(registration)}
      onClose={onClose}
      title={isTeam ? `Team: ${registration.teamName || 'Registered Team'}` : 'Participant Details'}
      maxWidth="max-w-2xl"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 text-xs">
          <div>
            <p className="font-bold text-slate-800 dark:text-white">{registration.eventId?.name || 'Event'}</p>
            <p className="text-slate-500 font-mono mt-0.5">Ticket: {registration.ticketId || '—'}</p>
            {registration.allocatedVenue && (
              <p className="text-primary font-semibold mt-0.5">
                Assigned Venue: {registration.allocatedVenue}
                {registration.venueSeatLabel ? ` (${registration.venueSeatLabel})` : ''}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="primary">{allParticipants.length} {allParticipants.length > 1 ? 'Members' : 'Student'}</Badge>
            <Badge
              variant={registration.status === 'absent' ? 'warning' : 'success'}
            >
              {['pending', 'approved'].includes(registration.status) ? 'registered' : (registration.status || 'registered')}
            </Badge>
          </div>
        </div>

        <div className="space-y-3">
          {allParticipants.map((p, idx) => (
            <div
              key={idx}
              className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white/40 dark:bg-slate-900/40 space-y-1.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-bold text-sm text-slate-800 dark:text-white">{p.name}</p>
                <Badge variant={idx === 0 ? 'primary' : 'secondary'}>{p.role}</Badge>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-xs text-slate-500">
                <p>Roll No: <span className="font-mono text-slate-700 dark:text-slate-300">{p.rollNo}</span></p>
                <p>Branch / Year: <span className="text-slate-700 dark:text-slate-300">{p.branch} · {formatYearLabel(p.year)}</span></p>
                <p>Email: <span className="text-slate-700 dark:text-slate-300">{p.email}</span></p>
                {p.phone && <p>Phone: <span className="text-slate-700 dark:text-slate-300">{p.phone}</span></p>}
              </div>
              {renderCustomEntries(p.customResponses, configuredFields)}
            </div>
          ))}
        </div>
      </div>
    </Modal>
  );
};

export default RegistrationDetailsModal;
