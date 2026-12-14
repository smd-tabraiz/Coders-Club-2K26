import { useState, useMemo } from 'react';
import {
  HiPlus,
  HiTrash,
  HiCheckCircle,
  HiExclamationTriangle,
} from 'react-icons/hi2';
import { registerForEvent } from '../../api/registration.service';
import { formatYearLabel, formatRuleLabel } from '../../utils/eventFormatters';
import Input from '../ui/Input';
import Button from '../ui/Button';
import Card from '../ui/Card';

const createEmptyMember = () => ({
  name: '',
  rollNo: '',
  branch: '',
  year: '',
  phone: '',
  email: '',
  customResponses: {},
});

const CustomFieldInput = ({ field, value, onChange }) => {
  if (field.type === 'select') {
    return (
      <div className="flex flex-col gap-1.5 w-full">
        <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">
          {field.label} {field.required && <span className="text-rose-500">*</span>}
        </label>
        <select
          value={value || ''}
          onChange={(e) => onChange(e.target.value)}
          required={field.required}
          className="w-full py-2.5 px-4 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-white rounded-xl outline-none focus:ring-2 focus:ring-primary text-sm"
        >
          <option value="">Select {field.label}</option>
          {(field.options || []).map((opt) => (
            <option key={opt} value={opt}>{opt}</option>
          ))}
        </select>
      </div>
    );
  }

  return (
    <Input
      label={field.label}
      type={field.type || 'text'}
      placeholder={field.placeholder || `Enter ${field.label.toLowerCase()}`}
      value={value || ''}
      onChange={(e) => onChange(e.target.value)}
      required={field.required}
    />
  );
};

const EventRegistrationForm = ({ event, user, onSuccess }) => {
  const teamConfig = event?.teamConfig || { mode: 'individual', minSize: 1, maxSize: 1 };
  const minSize = Math.max(1, Number(teamConfig.minSize) || 1);
  const maxSize = Math.max(minSize, Number(teamConfig.maxSize) || 1);
  const isTeamEvent = maxSize > 1 || teamConfig.mode !== 'individual';
  const constraints = useMemo(() => event?.teamConstraints || {}, [event]);
  const studentFields = event?.studentFields || {};
  const standardFields = studentFields.standardFields || {};
  const customFields = studentFields.customFields || [];
  const collectForAll = studentFields.collectFor !== 'leader';

  const [teamName, setTeamName] = useState('');
  const [regFormData, setRegFormData] = useState(() => ({
    name: user?.name || '',
    rollNo: user?.rollNo || '',
    branch: user?.department || 'CSE',
    year: user?.year ? String(user.year) : '3',
    phone: user?.phone || '',
    email: user?.email || '',
    customResponses: {},
  }));
  const [teamMembers, setTeamMembers] = useState(() =>
    Array.from({ length: Math.max(0, minSize - 1) }, () => createEmptyMember())
  );
  const [regLoading, setRegLoading] = useState(false);
  const [regError, setRegError] = useState('');

  const handleMemberChange = (idx, field, value) => {
    setTeamMembers((prev) =>
      prev.map((m, i) => (i === idx ? { ...m, [field]: value } : m))
    );
  };

  const handleMemberCustomChange = (idx, key, value) => {
    setTeamMembers((prev) =>
      prev.map((m, i) =>
        i === idx
          ? { ...m, customResponses: { ...(m.customResponses || {}), [key]: value } }
          : m
      )
    );
  };

  const handleAddTeammate = () => {
    if (1 + teamMembers.length >= maxSize) return;
    setTeamMembers((prev) => [...prev, createEmptyMember()]);
  };

  const handleRemoveTeammate = (idx) => {
    if (1 + teamMembers.length <= minSize) return;
    setTeamMembers((prev) => prev.filter((_, i) => i !== idx));
  };

  const constraintChecks = useMemo(() => {
    const checks = [];
    const allMembers = [regFormData, ...teamMembers];
    const totalCount = allMembers.length;

    if (isTeamEvent) {
      const sizeValid =
        teamConfig.mode === 'fixed'
          ? totalCount === minSize
          : totalCount >= minSize && totalCount <= maxSize;
      checks.push({
        label:
          teamConfig.mode === 'fixed'
            ? `Exact team size: ${totalCount} / ${minSize} members`
            : `Team size: ${totalCount} (allowed ${minSize}–${maxSize})`,
        passed: sizeValid,
      });
    }

    const allowedYears =
      Array.isArray(constraints.allowedYears) && constraints.allowedYears.length > 0
        ? constraints.allowedYears
        : [1, 2, 3, 4];
    if (allowedYears.length < 4) {
      const yearsValid = allMembers.every(
        (m) => m.year && allowedYears.includes(Number(m.year))
      );
      checks.push({
        label: `Eligible years only (${allowedYears.map(formatYearLabel).join(', ')})`,
        passed: yearsValid,
      });
    }

    const allowedBranches = Array.isArray(constraints.allowedBranches)
      ? constraints.allowedBranches.filter(Boolean)
      : [];
    if (allowedBranches.length > 0) {
      const upperAllowed = new Set(allowedBranches.map((b) => b.toUpperCase()));
      const branchesValid = allMembers.every(
        (m) => m.branch && upperAllowed.has(m.branch.trim().toUpperCase())
      );
      checks.push({
        label: `Eligible branches: ${allowedBranches.join(', ')}`,
        passed: branchesValid,
      });
    }

    const yearRules = Array.isArray(constraints.yearRules) ? constraints.yearRules : [];
    const yearCounts = { 1: 0, 2: 0, 3: 0, 4: 0 };
    allMembers.forEach((m) => {
      const yr = Number(m.year);
      if ([1, 2, 3, 4].includes(yr)) yearCounts[yr] += 1;
    });

    yearRules.forEach((rule) => {
      const actual = yearCounts[Number(rule.year)] || 0;
      const count = Number(rule.count) || 0;
      let passed = true;
      if (rule.ruleType === 'min') passed = actual >= count;
      if (rule.ruleType === 'max') passed = actual <= count;
      if (rule.ruleType === 'exact') passed = actual === count;
      checks.push({
        label: `${formatRuleLabel(rule)} (currently ${actual})`,
        passed,
      });
    });

    return checks;
  }, [regFormData, teamMembers, isTeamEvent, teamConfig.mode, minSize, maxSize, constraints]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setRegLoading(true);
    setRegError('');

    try {
      const payload = {
        name: regFormData.name,
        rollNo: regFormData.rollNo,
        branch: regFormData.branch,
        year: Number(regFormData.year),
        phone: regFormData.phone,
        email: regFormData.email,
        customResponses: regFormData.customResponses,
        teamName: isTeamEvent ? teamName : '',
        teamMembers: isTeamEvent
          ? teamMembers.map((m) => ({
              ...m,
              year: m.year ? Number(m.year) : null,
            }))
          : [],
      };

      const res = await registerForEvent(event._id, payload);
      const reg = res.data.data;
      onSuccess?.({
        eventId: event._id,
        ticketId: reg.ticketId,
        eventName: event.name,
        teamName: reg.teamName || '',
        teamCount: 1 + (Array.isArray(reg.teamMembers) ? reg.teamMembers.length : 0),
        name: reg.name || regFormData.name,
        rollNo: reg.rollNo || regFormData.rollNo,
        date: event.date,
        venue: event.venue,
      });
    } catch (err) {
      setRegError(err.response?.data?.message || 'Registration failed. Please try again.');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setRegLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
      {/* Main Form Column */}
      <div className="lg:col-span-2 space-y-6">
        {regError && (
          <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-sm font-semibold">
            {regError}
          </div>
        )}

        {isTeamEvent && (
          <Card className="space-y-4">
            <h3 className="text-base font-bold text-slate-800 dark:text-white">Team Identity</h3>
            <Input
              label="Team Name"
              placeholder="e.g. Code Ninjas"
              value={teamName}
              onChange={(e) => setTeamName(e.target.value)}
              required
            />
          </Card>
        )}

        {/* Leader / Participant Details */}
        <Card className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-800 dark:text-white">
              {isTeamEvent ? 'Member 1 · Team Leader' : 'Participant Details'}
            </h3>
            <span className="text-xs font-semibold text-primary">Leader</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Full Name"
              value={regFormData.name}
              onChange={(e) => setRegFormData({ ...regFormData, name: e.target.value })}
              required
            />
            {standardFields.rollNo !== false && (
              <Input
                label="Roll Number"
                value={regFormData.rollNo}
                onChange={(e) => setRegFormData({ ...regFormData, rollNo: e.target.value })}
                required
              />
            )}
            {standardFields.branch !== false && (
              <Input
                label="Branch"
                placeholder="e.g. CSE"
                value={regFormData.branch}
                onChange={(e) => setRegFormData({ ...regFormData, branch: e.target.value })}
                required
              />
            )}
            {standardFields.year !== false && (
              <div className="flex flex-col gap-1.5 w-full">
                <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                  Academic Year <span className="text-rose-500">*</span>
                </label>
                <select
                  value={regFormData.year}
                  onChange={(e) => setRegFormData({ ...regFormData, year: e.target.value })}
                  required
                  className="w-full py-3 px-4 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-white rounded-xl outline-none focus:ring-2 focus:ring-primary text-sm"
                >
                  <option value="">Select Year</option>
                  {[1, 2, 3, 4].map((yr) => (
                    <option key={yr} value={yr}>{formatYearLabel(yr)}</option>
                  ))}
                </select>
              </div>
            )}
            {standardFields.phone !== false && (
              <Input
                label="Phone"
                value={regFormData.phone}
                onChange={(e) => setRegFormData({ ...regFormData, phone: e.target.value })}
                required
              />
            )}
            {standardFields.email !== false && (
              <Input
                label="Email"
                type="email"
                value={regFormData.email}
                onChange={(e) => setRegFormData({ ...regFormData, email: e.target.value })}
                required
              />
            )}
          </div>

          {customFields.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-slate-200/10">
              {customFields.map((field) => (
                <CustomFieldInput
                  key={field.key}
                  field={field}
                  value={regFormData.customResponses?.[field.key]}
                  onChange={(val) =>
                    setRegFormData((prev) => ({
                      ...prev,
                      customResponses: { ...(prev.customResponses || {}), [field.key]: val },
                    }))
                  }
                />
              ))}
            </div>
          )}
        </Card>

        {/* Additional Team Members */}
        {isTeamEvent && (
          <div className="space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-800 dark:text-white">
                Team Members ({1 + teamMembers.length} / {maxSize})
              </h3>
              {teamConfig.mode === 'range' && 1 + teamMembers.length < maxSize && (
                <Button type="button" variant="outline" size="sm" onClick={handleAddTeammate}>
                  <HiPlus className="w-4 h-4 mr-1" /> Add Teammate
                </Button>
              )}
            </div>

            {teamMembers.map((member, idx) => (
              <Card key={idx} className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-primary">
                    Member {idx + 2}
                  </span>
                  {teamConfig.mode === 'range' && 1 + teamMembers.length > minSize && (
                    <button
                      type="button"
                      onClick={() => handleRemoveTeammate(idx)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-rose-500 hover:underline cursor-pointer"
                    >
                      <HiTrash className="w-4 h-4" /> Remove
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input
                    label="Full Name"
                    value={member.name}
                    onChange={(e) => handleMemberChange(idx, 'name', e.target.value)}
                    required
                  />
                  {standardFields.rollNo !== false && (
                    <Input
                      label="Roll Number"
                      value={member.rollNo}
                      onChange={(e) => handleMemberChange(idx, 'rollNo', e.target.value)}
                      required
                    />
                  )}
                  {standardFields.branch !== false && (
                    <Input
                      label="Branch"
                      placeholder="e.g. CSE"
                      value={member.branch}
                      onChange={(e) => handleMemberChange(idx, 'branch', e.target.value)}
                      required
                    />
                  )}
                  {standardFields.year !== false && (
                    <div className="flex flex-col gap-1.5 w-full">
                      <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                        Academic Year <span className="text-rose-500">*</span>
                      </label>
                      <select
                        value={member.year}
                        onChange={(e) => handleMemberChange(idx, 'year', e.target.value)}
                        required
                        className="w-full py-3 px-4 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-white rounded-xl outline-none focus:ring-2 focus:ring-primary text-sm"
                      >
                        <option value="">Select Year</option>
                        {[1, 2, 3, 4].map((yr) => (
                          <option key={yr} value={yr}>{formatYearLabel(yr)}</option>
                        ))}
                      </select>
                    </div>
                  )}
                  {standardFields.phone !== false && (
                    <Input
                      label="Phone"
                      value={member.phone}
                      onChange={(e) => handleMemberChange(idx, 'phone', e.target.value)}
                    />
                  )}
                  {standardFields.email !== false && (
                    <Input
                      label="Email"
                      type="email"
                      value={member.email}
                      onChange={(e) => handleMemberChange(idx, 'email', e.target.value)}
                      required
                    />
                  )}
                </div>

                {collectForAll && customFields.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-slate-200/10">
                    {customFields.map((field) => (
                      <CustomFieldInput
                        key={field.key}
                        field={field}
                        value={member.customResponses?.[field.key]}
                        onChange={(val) => handleMemberCustomChange(idx, field.key, val)}
                      />
                    ))}
                  </div>
                )}
              </Card>
            ))}
          </div>
        )}

        <Button type="submit" variant="primary" loading={regLoading} className="w-full py-3.5 text-sm">
          {isTeamEvent ? 'Submit Team Registration' : 'Submit Registration'}
        </Button>
      </div>

      {/* Right Sticky Summary & Live Constraints Sidebar */}
      <div className="space-y-6 lg:sticky lg:top-28">
        {constraintChecks.length > 0 && (
          <Card className="space-y-3">
            <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider">
              Live Eligibility Check
            </h4>
            <div className="space-y-2.5">
              {constraintChecks.map((check, i) => (
                <div
                  key={i}
                  className={`flex items-start gap-2.5 text-xs font-semibold ${
                    check.passed ? 'text-emerald-500' : 'text-amber-500'
                  }`}
                >
                  {check.passed ? (
                    <HiCheckCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                  ) : (
                    <HiExclamationTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                  )}
                  <span>{check.label}</span>
                </div>
              ))}
            </div>
            {constraints.customNote && (
              <p className="text-xs text-slate-500 pt-2 border-t border-slate-200/10">
                {constraints.customNote}
              </p>
            )}
          </Card>
        )}

        <Card className="space-y-3 text-xs text-slate-500">
          <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider">
            Event Guidelines
          </h4>
          {event.rules?.length > 0 ? (
            <ul className="space-y-2 list-disc list-inside">
              {event.rules.slice(0, 5).map((r, i) => (
                <li key={i}>{r}</li>
              ))}
            </ul>
          ) : (
            <p>All team members must carry valid college ID cards at the venue.</p>
          )}
        </Card>
      </div>
    </form>
  );
};

export default EventRegistrationForm;
