import { useState, useEffect, useRef } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../context/NotificationContext';
import {
  HiArrowLeft,
  HiArrowRight,
  HiCheck,
  HiPlus,
  HiTrash,
  HiPhoto,
  HiXMark,
  HiUserGroup,
  HiShieldCheck,
  HiClipboardDocumentList,
  HiSparkles,
  HiDocumentText,
  HiArrowDownTray,
  HiArrowPath,
} from 'react-icons/hi2';
import {
  createEvent,
  getEventById,
  updateEvent,
  downloadParticipantsTemplate,
  downloadEventParticipantsExcel,
  syncEventParticipantsExcel,
} from '../../api/event.service';
import Card from '../../components/ui/Card';
import Input from '../../components/ui/Input';
import Button from '../../components/ui/Button';
import Badge from '../../components/ui/Badge';

const PRESET_CATEGORIES = ['workshop', 'hackathon', 'competition', 'seminar', 'webinar'];
const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const COMMON_BRANCHES = ['CSE', 'CSM', 'CSD', 'ECE', 'EEE', 'MECH', 'CIVIL'];
const YEAR_OPTIONS = [
  { value: 1, label: '1st Year' },
  { value: 2, label: '2nd Year' },
  { value: 3, label: '3rd Year' },
  { value: 4, label: '4th Year' },
];

const CUSTOM_FIELD_PRESETS = [
  { key: 'github_url', label: 'GitHub Profile URL', type: 'url', placeholder: 'https://github.com/username', required: false },
  { key: 'linkedin_url', label: 'LinkedIn Profile URL', type: 'url', placeholder: 'https://linkedin.com/in/username', required: false },
  { key: 'coding_handle', label: 'LeetCode / CodeChef Handle', type: 'text', placeholder: '@handle', required: false },
  { key: 'tshirt_size', label: 'T-Shirt Size', type: 'select', options: ['S', 'M', 'L', 'XL', 'XXL'], required: true },
  { key: 'tech_stack', label: 'Primary Tech Stack', type: 'text', placeholder: 'e.g. React, Node.js, Python', required: false },
];

const STEPS = [
  { id: 1, title: 'Basic Info & Media', desc: 'Name, category, banner & posters' },
  { id: 2, title: 'Venue & Schedule', desc: 'Date, time, venue, fee & seats' },
  { id: 3, title: 'Teams & Constraints', desc: 'Team size, year rules & student data' },
  { id: 4, title: 'Coordinators & Review', desc: 'Contacts, rules & publish' },
];

const resizeEventImage = (file, maxDim = 1200) =>
  new Promise((resolve, reject) => {
    if (file.type === 'image/gif') return resolve(file);
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const width = Math.max(1, Math.round(img.width * scale));
      const height = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => {
          if (!blob) return reject(new Error('Could not process image'));
          resolve(new File([blob], file.name.replace(/\.[^.]+$/, '.jpg'), { type: 'image/jpeg' }));
        },
        'image/jpeg',
        0.85
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Invalid image file'));
    };
    img.src = objectUrl;
  });

const formatYearLabel = (y) => {
  if (y === 1) return '1st Year';
  if (y === 2) return '2nd Year';
  if (y === 3) return '3rd Year';
  if (y === 4) return '4th Year';
  return `Year ${y}`;
};

const formatRuleLabel = (rule) => {
  const prefix = rule.ruleType === 'min' ? 'At least' : rule.ruleType === 'max' ? 'At most' : 'Exactly';
  return `${prefix} ${rule.count} × ${formatYearLabel(Number(rule.year))}`;
};

const CreateEvent = () => {
  const { id } = useParams();
  const isEditMode = Boolean(id);
  const { user } = useAuth();
  const { fetchNotifications } = useNotifications();
  const navigate = useNavigate();
  const bannerInputRef = useRef(null);
  const posterInputRef = useRef(null);
  const excelInputRef = useRef(null);

  const [currentStep, setCurrentStep] = useState(1);

  const [formData, setFormData] = useState({
    name: '',
    category: 'workshop',
    description: '',
    venue: '',
    date: '',
    time: '',
    registrationFee: '0',
    maxParticipants: '100',
    status: 'upcoming',
  });
  const [customCategory, setCustomCategory] = useState('');
  const [bannerUrlInput, setBannerUrlInput] = useState('');
  const [bannerFile, setBannerFile] = useState(null);
  const [bannerPreview, setBannerPreview] = useState('');
  const [existingPosters, setExistingPosters] = useState([]);
  const [newPosterFiles, setNewPosterFiles] = useState([]);

  // Step 3: Team size, constraints & student details configuration
  const [teamConfig, setTeamConfig] = useState({
    mode: 'individual', // 'individual' | 'fixed' | 'range'
    minSize: '1',
    maxSize: '1',
  });
  const [allowedYears, setAllowedYears] = useState([1, 2, 3, 4]);
  const [restrictBranches, setRestrictBranches] = useState(false);
  const [allowedBranches, setAllowedBranches] = useState([]);
  const [customBranchInput, setCustomBranchInput] = useState('');
  const [yearRules, setYearRules] = useState([]);
  const [constraintNote, setConstraintNote] = useState('');

  const [collectFor, setCollectFor] = useState('all'); // 'all' | 'leader'
  const [standardFields, setStandardFields] = useState({
    rollNo: true,
    branch: true,
    year: true,
    phone: true,
    email: true,
  });
  const [customFields, setCustomFields] = useState([]);

  // Step 4: Coordinators, rules & Excel participants sync
  const [rules, setRules] = useState(['']);
  const [coordinators, setCoordinators] = useState([{ name: '', phone: '', email: '' }]);
  const [participantsExcelFile, setParticipantsExcelFile] = useState(null);
  const [existingExcelMeta, setExistingExcelMeta] = useState(null);
  const [downloadingExcel, setDownloadingExcel] = useState(false);
  const [syncingExcelNow, setSyncingExcelNow] = useState(false);
  const [excelNotice, setExcelNotice] = useState('');

  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(isEditMode);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isEditMode) return;
    let active = true;
    const loadEvent = async () => {
      try {
        const res = await getEventById(id);
        if (!active) return;
        const ev = res.data.data;
        const loadedCategory = ev.category || 'workshop';
        const isPreset = PRESET_CATEGORIES.includes(loadedCategory);
        setFormData({
          name: ev.name || '',
          category: isPreset ? loadedCategory : 'other',
          description: ev.description || '',
          venue: ev.venue || '',
          date: ev.date ? new Date(ev.date).toISOString().split('T')[0] : '',
          time: ev.time || '',
          registrationFee: String(ev.registrationFee ?? 0),
          maxParticipants: String(ev.maxParticipants ?? 100),
          status: ev.status || 'upcoming',
        });
        if (!isPreset) {
          setCustomCategory(loadedCategory);
        }
        setBannerPreview(ev.banner || '');
        setBannerUrlInput(ev.banner && !ev.banner.startsWith('data:') ? ev.banner : '');
        setExistingPosters(Array.isArray(ev.posters) ? ev.posters : []);

        if (ev.teamConfig) {
          setTeamConfig({
            mode: ev.teamConfig.mode || 'individual',
            minSize: String(ev.teamConfig.minSize ?? 1),
            maxSize: String(ev.teamConfig.maxSize ?? 1),
          });
        }
        if (ev.teamConstraints) {
          setAllowedYears(
            ev.teamConstraints.allowedYears?.length ? ev.teamConstraints.allowedYears : [1, 2, 3, 4]
          );
          const branches = ev.teamConstraints.allowedBranches || [];
          setRestrictBranches(branches.length > 0);
          setAllowedBranches(branches);
          setYearRules(
            (ev.teamConstraints.yearRules || []).map((r) => ({
              year: Number(r.year) || 4,
              ruleType: r.ruleType || 'min',
              count: String(r.count ?? 1),
            }))
          );
          setConstraintNote(ev.teamConstraints.customNote || '');
        }
        if (ev.studentFields) {
          setCollectFor(ev.studentFields.collectFor || 'all');
          setStandardFields({
            rollNo: ev.studentFields.standardFields?.rollNo !== false,
            branch: ev.studentFields.standardFields?.branch !== false,
            year: ev.studentFields.standardFields?.year !== false,
            phone: ev.studentFields.standardFields?.phone !== false,
            email: ev.studentFields.standardFields?.email !== false,
          });
          setCustomFields(
            (ev.studentFields.customFields || []).map((f) => ({
              key: f.key || '',
              label: f.label || '',
              type: f.type || 'text',
              required: Boolean(f.required),
              optionsText: Array.isArray(f.options) ? f.options.join(', ') : '',
              placeholder: f.placeholder || '',
            }))
          );
        }

        setRules(ev.rules?.length ? ev.rules : ['']);
        setCoordinators(ev.coordinators?.length ? ev.coordinators : [{ name: '', phone: '', email: '' }]);
        if (ev.participantsExcelMeta?.fileName) {
          setExistingExcelMeta(ev.participantsExcelMeta);
        }
      } catch (err) {
        if (active) setError(err.response?.data?.message || 'Failed to load event for editing');
      } finally {
        if (active) setFetching(false);
      }
    };
    loadEvent();
    return () => {
      active = false;
    };
  }, [id, isEditMode]);

  const onChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const onNumericChange = (e) => {
    const digitsOnly = e.target.value.replace(/\D/g, '');
    setFormData({ ...formData, [e.target.name]: digitsOnly });
  };

  const handleBannerSelect = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      setError('Banner must be a JPEG, PNG, WEBP, or GIF image.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Banner image must be smaller than 5MB.');
      return;
    }
    try {
      const processed = await resizeEventImage(file, 1280);
      setBannerFile(processed);
      setBannerPreview(URL.createObjectURL(processed));
      setBannerUrlInput('');
      setError('');
    } catch (err) {
      setError(err.message || 'Could not process banner image.');
    }
  };

  const handleClearBanner = () => {
    setBannerFile(null);
    setBannerPreview('');
    setBannerUrlInput('');
  };

  const handlePosterSelect = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;

    const totalCurrent = existingPosters.length + newPosterFiles.length;
    if (totalCurrent + files.length > 5) {
      setError('You can attach up to 5 event posters.');
      return;
    }

    try {
      const processedItems = [];
      for (const file of files) {
        if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
          setError('Posters must be JPEG, PNG, WEBP, or GIF images.');
          return;
        }
        if (file.size > 5 * 1024 * 1024) {
          setError('Each poster image must be smaller than 5MB.');
          return;
        }
        const processed = await resizeEventImage(file, 1200);
        processedItems.push({ file: processed, preview: URL.createObjectURL(processed) });
      }
      setNewPosterFiles((prev) => [...prev, ...processedItems]);
      setError('');
    } catch (err) {
      setError(err.message || 'Could not process poster image.');
    }
  };

  const handleRemoveExistingPoster = (index) => {
    setExistingPosters((prev) => prev.filter((_, i) => i !== index));
  };

  const handleRemoveNewPoster = (index) => {
    setNewPosterFiles((prev) => prev.filter((_, i) => i !== index));
  };

  // Team size mode handler
  const handleTeamModeChange = (mode) => {
    if (mode === 'individual') {
      setTeamConfig({ mode, minSize: '1', maxSize: '1' });
    } else if (mode === 'fixed') {
      const nextSize = Number(teamConfig.maxSize) >= 2 ? teamConfig.maxSize : '4';
      setTeamConfig({ mode, minSize: nextSize, maxSize: nextSize });
    } else {
      const min = Number(teamConfig.minSize) >= 1 ? teamConfig.minSize : '2';
      const max = Number(teamConfig.maxSize) > Number(min) ? teamConfig.maxSize : '4';
      setTeamConfig({ mode, minSize: min, maxSize: max });
    }
  };

  const toggleAllowedYear = (yr) => {
    setAllowedYears((prev) => {
      if (prev.includes(yr)) {
        if (prev.length === 1) return prev; // keep at least one year
        return prev.filter((item) => item !== yr);
      }
      return [...prev, yr].sort((a, b) => a - b);
    });
  };

  const toggleBranch = (branch) => {
    setAllowedBranches((prev) =>
      prev.includes(branch) ? prev.filter((b) => b !== branch) : [...prev, branch]
    );
  };

  const handleAddCustomBranch = () => {
    const cleaned = customBranchInput.trim().toUpperCase();
    if (!cleaned) return;
    if (!allowedBranches.some((b) => b.toUpperCase() === cleaned)) {
      setAllowedBranches((prev) => [...prev, cleaned]);
    }
    setCustomBranchInput('');
  };

  // Year rules handlers
  const addYearRule = (preset = { year: 4, ruleType: 'min', count: '1' }) => {
    const yrNum = Number(preset.year);
    if (!allowedYears.includes(yrNum)) {
      setAllowedYears((prev) => [...prev, yrNum].sort((a, b) => a - b));
    }
    setYearRules((prev) => [...prev, { year: yrNum, ruleType: preset.ruleType, count: String(preset.count) }]);
  };

  const updateYearRule = (index, field, value) => {
    setYearRules((prev) =>
      prev.map((rule, i) => (i === index ? { ...rule, [field]: value } : rule))
    );
  };

  const removeYearRule = (index) => {
    setYearRules((prev) => prev.filter((_, i) => i !== index));
  };

  // Custom student fields handlers
  const addCustomFieldPreset = (preset) => {
    const exists = customFields.some(
      (f) => f.label.toLowerCase() === preset.label.toLowerCase()
    );
    if (exists) return;
    setCustomFields((prev) => [
      ...prev,
      {
        key: preset.key,
        label: preset.label,
        type: preset.type,
        required: Boolean(preset.required),
        optionsText: Array.isArray(preset.options) ? preset.options.join(', ') : '',
        placeholder: preset.placeholder || '',
      },
    ]);
  };

  const addBlankCustomField = () => {
    setCustomFields((prev) => [
      ...prev,
      { key: '', label: '', type: 'text', required: false, optionsText: '', placeholder: '' },
    ]);
  };

  const updateCustomField = (index, field, value) => {
    setCustomFields((prev) =>
      prev.map((item, i) => (i === index ? { ...item, [field]: value } : item))
    );
  };

  const removeCustomField = (index) => {
    setCustomFields((prev) => prev.filter((_, i) => i !== index));
  };

  // Dynamic coordinators & rules handlers
  const handleAddRule = () => setRules([...rules, '']);
  const handleRemoveRule = (index) => setRules(rules.filter((_, i) => i !== index));
  const handleRuleChange = (index, value) => {
    const next = [...rules];
    next[index] = value;
    setRules(next);
  };

  const handleAddCoordinator = () => setCoordinators([...coordinators, { name: '', phone: '', email: '' }]);
  const handleRemoveCoordinator = (index) => setCoordinators(coordinators.filter((_, i) => i !== index));
  const handleCoordinatorChange = (index, field, value) => {
    const next = [...coordinators];
    next[index][field] = value;
    setCoordinators(next);
  };

  const getEffectiveTeamBounds = () => {
    if (teamConfig.mode === 'individual') return { minSize: 1, maxSize: 1 };
    if (teamConfig.mode === 'fixed') {
      const size = parseInt(teamConfig.minSize, 10) || 0;
      return { minSize: size, maxSize: size };
    }
    return {
      minSize: parseInt(teamConfig.minSize, 10) || 0,
      maxSize: parseInt(teamConfig.maxSize, 10) || 0,
    };
  };

  const validateStep = (step) => {
    setError('');
    if (step === 1) {
      if (!formData.name.trim()) {
        setError('Please enter an event name.');
        return false;
      }
      const resolvedCategory =
        formData.category === 'other' ? customCategory.trim() : formData.category;
      if (resolvedCategory.length < 2) {
        setError('Please enter a custom category name (at least 2 characters).');
        return false;
      }
      if (!formData.description.trim()) {
        setError('Please add an event description.');
        return false;
      }
    }

    if (step === 2) {
      if (!formData.venue.trim()) {
        setError('Please enter the event venue or platform.');
        return false;
      }
      if (!formData.date) {
        setError('Please choose the event date.');
        return false;
      }
      if (!formData.time.trim()) {
        setError('Please enter the event time.');
        return false;
      }
      const maxSeats = parseInt(formData.maxParticipants, 10);
      if (!Number.isFinite(maxSeats) || maxSeats < 1) {
        setError('Max Seats must be at least 1.');
        return false;
      }
    }

    if (step === 3) {
      const { minSize, maxSize } = getEffectiveTeamBounds();
      if (teamConfig.mode === 'fixed' && (minSize < 2 || minSize > 20)) {
        setError('Fixed team size must be between 2 and 20 members.');
        return false;
      }
      if (teamConfig.mode === 'range' && (minSize < 1 || maxSize < minSize || maxSize > 20)) {
        setError('Please enter a valid team size range (min >= 1, max >= min, max <= 20).');
        return false;
      }
      if (allowedYears.length === 0) {
        setError('Select at least one eligible academic year.');
        return false;
      }
      if (restrictBranches && allowedBranches.length === 0) {
        setError('Select at least one branch or switch Branch Eligibility to All Branches.');
        return false;
      }

      let totalMinReq = 0;
      for (let i = 0; i < yearRules.length; i += 1) {
        const rule = yearRules[i];
        const cnt = parseInt(rule.count, 10);
        if (!Number.isFinite(cnt) || cnt < 0) {
          setError(`Year rule #${i + 1} must have a valid count (0 or more).`);
          return false;
        }
        if ((rule.ruleType === 'min' || rule.ruleType === 'exact') && cnt > maxSize) {
          setError(
            `${formatRuleLabel({ ...rule, count: cnt })} exceeds maximum team size (${maxSize}).`
          );
          return false;
        }
        if ((rule.ruleType === 'min' || rule.ruleType === 'exact') && cnt > 0 && !allowedYears.includes(Number(rule.year))) {
          setError(
            `${formatYearLabel(Number(rule.year))} is required by a team rule, so enable it under Eligible Years.`
          );
          return false;
        }
        if (rule.ruleType === 'min' || rule.ruleType === 'exact') {
          totalMinReq += cnt;
        }
      }
      if (totalMinReq > maxSize) {
        setError(
          `Combined required year minimums (${totalMinReq}) exceed max team size (${maxSize}).`
        );
        return false;
      }

      for (let i = 0; i < customFields.length; i += 1) {
        const cf = customFields[i];
        if (!cf.label.trim()) {
          setError(`Custom student field #${i + 1} needs a field label.`);
          return false;
        }
        if (cf.type === 'select') {
          const opts = cf.optionsText.split(',').map((o) => o.trim()).filter(Boolean);
          if (opts.length === 0) {
            setError(`Dropdown field "${cf.label}" needs at least one comma-separated option.`);
            return false;
          }
        }
      }
    }

    if (step === 4) {
      const validCoordinators = coordinators.filter((c) => c.name.trim() && c.phone.trim());
      if (validCoordinators.length === 0) {
        setError('Please add at least one coordinator with name and phone number.');
        return false;
      }
    }

    return true;
  };

  const handleNextStep = () => {
    if (validateStep(currentStep)) {
      setCurrentStep((prev) => Math.min(STEPS.length, prev + 1));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handlePrevStep = () => {
    setError('');
    setCurrentStep((prev) => Math.max(1, prev - 1));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleStepClick = (targetStep) => {
    if (targetStep === currentStep) return;
    if (targetStep < currentStep || isEditMode) {
      setError('');
      setCurrentStep(targetStep);
      return;
    }
    for (let s = currentStep; s < targetStep; s += 1) {
      if (!validateStep(s)) return;
    }
    setCurrentStep(targetStep);
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    if (currentStep < STEPS.length) {
      handleNextStep();
      return;
    }

    for (let s = 1; s <= STEPS.length; s += 1) {
      if (!validateStep(s)) {
        setCurrentStep(s);
        return;
      }
    }

    const resolvedCategory =
      formData.category === 'other' ? customCategory.trim() : formData.category;
    const maxSeats = parseInt(formData.maxParticipants, 10);
    const { minSize, maxSize } = getEffectiveTeamBounds();

    const payloadTeamConfig = {
      mode: teamConfig.mode,
      minSize,
      maxSize,
    };

    const payloadConstraints = {
      allowedYears,
      allowedBranches: restrictBranches ? allowedBranches : [],
      yearRules: yearRules.map((r) => ({
        year: Number(r.year),
        ruleType: r.ruleType,
        count: parseInt(r.count, 10) || 0,
      })),
      customNote: constraintNote.trim(),
    };

    const payloadStudentFields = {
      collectFor: teamConfig.mode === 'individual' ? 'leader' : collectFor,
      standardFields: {
        ...standardFields,
        branch: standardFields.branch || (restrictBranches && allowedBranches.length > 0),
        year: standardFields.year || yearRules.length > 0 || allowedYears.length < 4,
      },
      customFields: customFields.map((cf) => ({
        key: cf.key || undefined,
        label: cf.label.trim(),
        type: cf.type,
        required: Boolean(cf.required),
        options:
          cf.type === 'select'
            ? cf.optionsText.split(',').map((o) => o.trim()).filter(Boolean)
            : [],
        placeholder: cf.placeholder.trim(),
      })),
    };

    setLoading(true);
    try {
      const fd = new FormData();
      fd.append('name', formData.name.trim());
      fd.append('category', resolvedCategory);
      fd.append('description', formData.description.trim());
      fd.append('venue', formData.venue.trim());
      fd.append('date', formData.date);
      fd.append('time', formData.time.trim());
      fd.append('registrationFee', String(parseInt(formData.registrationFee, 10) || 0));
      fd.append('maxParticipants', String(maxSeats));
      fd.append('status', formData.status || 'upcoming');
      fd.append('rules', JSON.stringify(rules.filter((r) => r.trim() !== '')));
      fd.append('coordinators', JSON.stringify(coordinators.filter((c) => c.name.trim() !== '')));
      fd.append('teamConfig', JSON.stringify(payloadTeamConfig));
      fd.append('teamConstraints', JSON.stringify(payloadConstraints));
      fd.append('studentFields', JSON.stringify(payloadStudentFields));

      if (bannerFile) {
        fd.append('banner', bannerFile);
      } else if (bannerUrlInput.trim()) {
        fd.append('banner', bannerUrlInput.trim());
      }

      fd.append('posters', JSON.stringify(existingPosters));
      newPosterFiles.forEach((item) => {
        fd.append('posters', item.file);
      });

      if (participantsExcelFile) {
        fd.append('participantsExcel', participantsExcelFile);
      }

      if (isEditMode) {
        await updateEvent(id, fd);
      } else {
        await createEvent(fd);
        await fetchNotifications();
      }
      navigate('/dashboard/admin/events');
    } catch (err) {
      const apiMsg = err.response?.data?.message || err.response?.data?.errors?.[0]?.msg;
      setError(apiMsg || 'Failed to save event. Please check all required fields.');
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadParticipantsExcel = async () => {
    setDownloadingExcel(true);
    try {
      if (isEditMode) {
        await downloadEventParticipantsExcel(id, `${formData.name || 'event'}-participants.xlsx`);
      } else {
        await downloadParticipantsTemplate();
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to download participants Excel file');
    } finally {
      setDownloadingExcel(false);
    }
  };

  const handleSyncExcelNow = async () => {
    if (!isEditMode || !participantsExcelFile) return;
    setSyncingExcelNow(true);
    setExcelNotice('');
    try {
      const fd = new FormData();
      fd.append('participantsExcel', participantsExcelFile);
      const res = await syncEventParticipantsExcel(id, fd);
      const summary = res.data?.data;
      if (summary) {
        setExistingExcelMeta({
          fileName: summary.fileName,
          syncedAt: new Date().toISOString(),
          syncedCount: summary.syncedCount,
        });
        setExcelNotice(
          `Synced ${summary.syncedCount} participant(s) (${summary.createdCount} added, ${summary.updatedCount} updated) live with event registrations.`
        );
      }
      setParticipantsExcelFile(null);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to synchronize participants Excel file');
    } finally {
      setSyncingExcelNow(false);
    }
  };

  if (fetching) {
    return <div className="py-20 text-center text-slate-400">Loading event...</div>;
  }

  const isAdmin = user && (user.role === 'admin' || user.role === 'superadmin');
  if (!isAdmin) {
    return (
      <div className="text-center py-20">
        <p className="text-rose-500 font-bold">Access Denied. Admins only.</p>
        <Link to="/dashboard" className="mt-4 inline-block btn btn-primary">Dashboard</Link>
      </div>
    );
  }

  const { minSize: effectiveMin, maxSize: effectiveMax } = getEffectiveTeamBounds();
  const teamLabel =
    teamConfig.mode === 'individual'
      ? 'Individual (1 Student)'
      : teamConfig.mode === 'fixed'
      ? `Fixed Team (${effectiveMin} Students)`
      : `Team (${effectiveMin}–${effectiveMax} Students)`;

  return (
    <div className="space-y-8 select-none max-w-4xl">
      {/* Back Link */}
      <Link to="/dashboard/events" className="inline-flex items-center gap-2 text-slate-500 hover:text-slate-800 dark:hover:text-white transition-colors text-sm font-bold">
        <HiArrowLeft /> Back to Events
      </Link>

      <div>
        <h1 className="text-3xl font-extrabold text-slate-800 dark:text-white">
          {isEditMode ? 'Edit Event' : 'Create Event'}
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Complete the {STEPS.length} guided steps to configure details, team size, constraints, and registration fields.
        </p>
      </div>

      {/* Stepper Bar */}
      <Card className="p-4 sm:p-5">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {STEPS.map((step) => {
            const isCompleted = currentStep > step.id;
            const isActive = currentStep === step.id;
            return (
              <button
                key={step.id}
                type="button"
                onClick={() => handleStepClick(step.id)}
                className={`text-left p-3 rounded-xl border transition-all cursor-pointer flex items-start gap-3 ${
                  isActive
                    ? 'border-primary bg-primary/10 shadow-sm'
                    : isCompleted
                    ? 'border-emerald-500/30 bg-emerald-500/5 hover:border-emerald-500/50'
                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div
                  className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-extrabold flex-shrink-0 ${
                    isActive
                      ? 'bg-primary text-white'
                      : isCompleted
                      ? 'bg-emerald-500 text-white'
                      : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                  }`}
                >
                  {isCompleted ? <HiCheck className="w-4 h-4" /> : step.id}
                </div>
                <div className="min-w-0">
                  <p className={`text-xs font-bold truncate ${isActive ? 'text-primary' : 'text-slate-800 dark:text-slate-100'}`}>
                    {step.title}
                  </p>
                  <p className="text-[11px] text-slate-500 line-clamp-1">{step.desc}</p>
                </div>
              </button>
            );
          })}
        </div>
      </Card>

      {error && (
        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-sm font-medium">
          {error}
        </div>
      )}

      <form onSubmit={onSubmit} className="space-y-8">
        {/* STEP 1: Basic Info & Media */}
        {currentStep === 1 && (
          <div className="space-y-8">
            <Card className="space-y-6">
              <h3 className="font-bold text-slate-800 dark:text-white">Step 1 · Basic Info</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <Input
                  label="Event Name"
                  name="name"
                  placeholder="e.g. Code Sprint 2026"
                  value={formData.name}
                  onChange={onChange}
                  required
                />
                <div className="flex flex-col gap-1.5 w-full">
                  <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">Category</label>
                  <select
                    name="category"
                    value={formData.category}
                    onChange={onChange}
                    className="w-full py-3 px-4 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-white rounded-xl outline-none focus:ring-2 focus:ring-primary"
                  >
                    <option value="workshop">Workshop</option>
                    <option value="hackathon">Hackathon</option>
                    <option value="competition">Competition</option>
                    <option value="seminar">Seminar</option>
                    <option value="webinar">Webinar</option>
                    <option value="other">Other (Custom)</option>
                  </select>
                </div>
                {formData.category === 'other' && (
                  <div className="md:col-span-2">
                    <Input
                      label="Custom Category Name"
                      name="customCategory"
                      placeholder="e.g. Bootcamp, Tech Talk, Ideathon"
                      value={customCategory}
                      onChange={(e) => setCustomCategory(e.target.value)}
                      required
                    />
                  </div>
                )}
                <div className="md:col-span-2 flex flex-col gap-1.5 w-full">
                  <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">Event Description</label>
                  <textarea
                    name="description"
                    placeholder="Describe what this event is about..."
                    value={formData.description}
                    onChange={onChange}
                    rows={4}
                    className="w-full py-3 px-4 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-white rounded-xl outline-none focus:ring-2 focus:ring-primary focus:border-primary transition-all duration-300"
                    required
                  />
                </div>
              </div>
            </Card>

            <Card className="space-y-6">
              <div>
                <h3 className="font-bold text-slate-800 dark:text-white">Event Banner &amp; Posters</h3>
                <p className="text-xs text-slate-500 mt-0.5">Upload a cover banner and optional promotional posters (JPEG, PNG, WEBP, GIF up to 5MB)</p>
              </div>

              <input
                ref={bannerInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                onChange={handleBannerSelect}
                className="hidden"
              />
              <input
                ref={posterInputRef}
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp,image/gif"
                onChange={handlePosterSelect}
                className="hidden"
              />

              <div className="space-y-3">
                <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">Main Event Banner</label>
                {bannerPreview ? (
                  <div className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900">
                    <img src={bannerPreview} alt="Event banner preview" className="w-full h-48 object-cover" />
                    <div className="absolute top-3 right-3 flex gap-2">
                      <button
                        type="button"
                        onClick={() => bannerInputRef.current?.click()}
                        className="px-3 py-1.5 rounded-lg bg-slate-900/80 hover:bg-slate-900 text-white text-xs font-semibold cursor-pointer backdrop-blur-sm"
                      >
                        Change
                      </button>
                      <button
                        type="button"
                        onClick={handleClearBanner}
                        aria-label="Remove banner"
                        className="p-1.5 rounded-lg bg-rose-600/90 hover:bg-rose-600 text-white cursor-pointer"
                      >
                        <HiXMark className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => bannerInputRef.current?.click()}
                    className="w-full py-8 px-4 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-primary/60 bg-slate-50/50 dark:bg-slate-900/40 flex flex-col items-center justify-center gap-2 text-slate-500 hover:text-primary transition-colors cursor-pointer"
                  >
                    <HiPhoto className="w-8 h-8" />
                    <span className="text-sm font-semibold">Click to upload Event Banner</span>
                    <span className="text-xs text-slate-400">Recommended 16:9 cover image</span>
                  </button>
                )}

                <Input
                  label="Or Banner Image URL (optional)"
                  type="url"
                  placeholder="https://example.com/banner.jpg"
                  value={bannerUrlInput}
                  onChange={(e) => {
                    setBannerFile(null);
                    setBannerUrlInput(e.target.value);
                    setBannerPreview(e.target.value);
                  }}
                />
              </div>

              <div className="space-y-3 pt-2 border-t border-slate-200/10">
                <div className="flex items-center justify-between">
                  <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                    Event Posters ({existingPosters.length + newPosterFiles.length}/5)
                  </label>
                  {existingPosters.length + newPosterFiles.length < 5 && (
                    <button
                      type="button"
                      onClick={() => posterInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary/10 hover:bg-primary/20 text-primary text-xs font-bold transition-colors cursor-pointer"
                    >
                      <HiPlus className="w-4 h-4" /> Add Posters
                    </button>
                  )}
                </div>

                {existingPosters.length === 0 && newPosterFiles.length === 0 ? (
                  <p className="text-xs text-slate-500">No posters added yet. Click &ldquo;Add Posters&rdquo; to attach promotional posters.</p>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
                    {existingPosters.map((url, idx) => (
                      <div key={`existing-${idx}`} className="relative group rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 h-28 bg-slate-100 dark:bg-slate-900">
                        <img src={url} alt={`Poster ${idx + 1}`} className="w-full h-full object-cover" />
                        <button
                          type="button"
                          onClick={() => handleRemoveExistingPoster(idx)}
                          aria-label={`Remove poster ${idx + 1}`}
                          className="absolute top-1.5 right-1.5 p-1 rounded-full bg-rose-600/90 text-white opacity-90 hover:opacity-100 cursor-pointer"
                        >
                          <HiXMark className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                    {newPosterFiles.map((item, idx) => (
                      <div key={`new-${idx}`} className="relative group rounded-xl overflow-hidden border border-primary/40 h-28 bg-slate-100 dark:bg-slate-900">
                        <img src={item.preview} alt={`New poster ${idx + 1}`} className="w-full h-full object-cover" />
                        <button
                          type="button"
                          onClick={() => handleRemoveNewPoster(idx)}
                          aria-label={`Remove new poster ${idx + 1}`}
                          className="absolute top-1.5 right-1.5 p-1 rounded-full bg-rose-600/90 text-white opacity-90 hover:opacity-100 cursor-pointer"
                        >
                          <HiXMark className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </Card>
          </div>
        )}

        {/* STEP 2: Schedule, Venue & Capacity */}
        {currentStep === 2 && (
          <Card className="space-y-6">
            <h3 className="font-bold text-slate-800 dark:text-white">Step 2 · Venue, Schedule &amp; Seats</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <Input
                label="Venue / Platform"
                name="venue"
                placeholder="e.g. CSE Seminar Hall / Zoom"
                value={formData.venue}
                onChange={onChange}
                required
              />
              <div className="flex flex-col gap-1.5 w-full">
                <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                  Event Date <span className="text-red-500">*</span>
                </label>
                <input
                  type="date"
                  name="date"
                  value={formData.date}
                  onChange={onChange}
                  required
                  className="w-full py-3 px-4 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-white rounded-xl outline-none focus:ring-2 focus:ring-primary focus:border-primary transition-all duration-300 [color-scheme:light] dark:[color-scheme:dark]"
                />
              </div>
              <Input
                label="Event Time"
                type="text"
                name="time"
                placeholder="e.g. 10:00 AM"
                value={formData.time}
                onChange={onChange}
                required
              />
              <div className="grid grid-cols-2 gap-4">
                <Input
                  label="Reg Fee (₹)"
                  type="text"
                  inputMode="numeric"
                  name="registrationFee"
                  placeholder="0"
                  value={formData.registrationFee}
                  onChange={onNumericChange}
                />
                <Input
                  label="Max Seats / Teams"
                  type="text"
                  inputMode="numeric"
                  name="maxParticipants"
                  placeholder="100"
                  value={formData.maxParticipants}
                  onChange={onNumericChange}
                  required
                />
              </div>
              <div className="flex flex-col gap-1.5 w-full">
                <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">Event Status</label>
                <select
                  name="status"
                  value={formData.status}
                  onChange={onChange}
                  className="w-full py-3 px-4 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-white rounded-xl outline-none focus:ring-2 focus:ring-primary"
                >
                  <option value="upcoming">Upcoming (Open for registration)</option>
                  <option value="ongoing">Ongoing</option>
                  <option value="completed">Completed</option>
                </select>
              </div>
            </div>
          </Card>
        )}

        {/* STEP 3: Team Size, Year Constraints & Student Details */}
        {currentStep === 3 && (
          <div className="space-y-8">
            {/* Team Size Card */}
            <Card className="space-y-6">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-primary/10 text-primary">
                  <HiUserGroup className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-800 dark:text-white">Team Size Configuration</h3>
                  <p className="text-xs text-slate-500">Choose whether students register solo, in a fixed-size team, or within a team size range</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {[
                  { id: 'individual', label: 'Individual (Solo)', sub: '1 student per registration' },
                  { id: 'fixed', label: 'Fixed Team Size', sub: 'Exact number of members' },
                  { id: 'range', label: 'Flexible Range', sub: 'Min to Max team members' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleTeamModeChange(opt.id)}
                    className={`p-4 rounded-xl border text-left transition-all cursor-pointer ${
                      teamConfig.mode === opt.id
                        ? 'border-primary bg-primary/10 ring-1 ring-primary'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <p className="font-bold text-sm text-slate-800 dark:text-white">{opt.label}</p>
                    <p className="text-xs text-slate-500 mt-0.5">{opt.sub}</p>
                  </button>
                ))}
              </div>

              {teamConfig.mode === 'fixed' && (
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                        Exact Team Size (including Leader)
                      </label>
                      <p className="text-xs text-slate-500">Every registered team must have exactly this many students.</p>
                    </div>
                    <div className="flex items-center gap-2">
                      {[2, 3, 4, 5, 6].map((presetSize) => (
                        <button
                          key={presetSize}
                          type="button"
                          onClick={() => setTeamConfig({ mode: 'fixed', minSize: String(presetSize), maxSize: String(presetSize) })}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                            Number(teamConfig.minSize) === presetSize
                              ? 'bg-primary text-white'
                              : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {presetSize}
                        </button>
                      ))}
                      <input
                        type="text"
                        inputMode="numeric"
                        value={teamConfig.minSize}
                        onChange={(e) => {
                          const val = e.target.value.replace(/\D/g, '');
                          setTeamConfig({ mode: 'fixed', minSize: val, maxSize: val });
                        }}
                        className="w-16 py-1.5 px-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-center text-sm font-bold outline-none focus:ring-2 focus:ring-primary"
                      />
                    </div>
                  </div>
                </div>
              )}

              {teamConfig.mode === 'range' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
                  <Input
                    label="Minimum Members (including Leader)"
                    type="text"
                    inputMode="numeric"
                    value={teamConfig.minSize}
                    onChange={(e) => setTeamConfig({ ...teamConfig, minSize: e.target.value.replace(/\D/g, '') })}
                    placeholder="2"
                  />
                  <Input
                    label="Maximum Members (including Leader)"
                    type="text"
                    inputMode="numeric"
                    value={teamConfig.maxSize}
                    onChange={(e) => setTeamConfig({ ...teamConfig, maxSize: e.target.value.replace(/\D/g, '') })}
                    placeholder="4"
                  />
                </div>
              )}
            </Card>

            {/* Constraints Card */}
            <Card className="space-y-6">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-amber-500/10 text-amber-500">
                  <HiShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-800 dark:text-white">Eligibility &amp; Team Constraints</h3>
                  <p className="text-xs text-slate-500">Enforce academic year composition rules (e.g., must include one 4th year) and branch eligibility</p>
                </div>
              </div>

              {/* Year Composition Rules */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                    Year Composition Rules (Per Registration / Team)
                  </label>
                  <button
                    type="button"
                    onClick={() => addYearRule()}
                    className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline cursor-pointer"
                  >
                    <HiPlus /> Add Custom Rule
                  </button>
                </div>

                {/* Quick Presets */}
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => addYearRule({ year: 4, ruleType: 'min', count: '1' })}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-primary/10 hover:bg-primary/20 text-primary text-xs font-semibold cursor-pointer"
                  >
                    <HiSparkles className="w-3.5 h-3.5" /> + At least 1 × 4th Year
                  </button>
                  <button
                    type="button"
                    onClick={() => addYearRule({ year: 4, ruleType: 'exact', count: '1' })}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer"
                  >
                    + Exactly 1 × 4th Year
                  </button>
                  <button
                    type="button"
                    onClick={() => addYearRule({ year: 3, ruleType: 'min', count: '1' })}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer"
                  >
                    + At least 1 × 3rd Year
                  </button>
                  <button
                    type="button"
                    onClick={() => addYearRule({ year: 1, ruleType: 'max', count: '2' })}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer"
                  >
                    + Max 2 × 1st Year
                  </button>
                </div>

                {yearRules.length === 0 ? (
                  <p className="text-xs text-slate-500">No year composition rule added. Click a preset above or &ldquo;Add Custom Rule&rdquo;.</p>
                ) : (
                  <div className="space-y-2.5">
                    {yearRules.map((rule, idx) => (
                      <div
                        key={idx}
                        className="flex flex-wrap items-center gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800"
                      >
                        <select
                          value={rule.ruleType}
                          onChange={(e) => updateYearRule(idx, 'ruleType', e.target.value)}
                          className="py-2 px-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-semibold outline-none"
                        >
                          <option value="min">At least</option>
                          <option value="exact">Exactly</option>
                          <option value="max">At most</option>
                        </select>
                        <input
                          type="text"
                          inputMode="numeric"
                          value={rule.count}
                          onChange={(e) => updateYearRule(idx, 'count', e.target.value.replace(/\D/g, ''))}
                          className="w-16 py-2 px-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-center text-xs font-bold outline-none"
                        />
                        <span className="text-xs text-slate-500 font-medium">student(s) from</span>
                        <select
                          value={rule.year}
                          onChange={(e) => updateYearRule(idx, 'year', Number(e.target.value))}
                          className="py-2 px-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-semibold outline-none"
                        >
                          {YEAR_OPTIONS.map((yr) => (
                            <option key={yr.value} value={yr.value}>{yr.label}</option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => removeYearRule(idx)}
                          aria-label="Remove year rule"
                          className="ml-auto p-2 rounded-lg text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                        >
                          <HiTrash className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Eligible Academic Years */}
              <div className="space-y-2.5 pt-2 border-t border-slate-200/10">
                <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                  Eligible Academic Years
                </label>
                <div className="flex flex-wrap gap-2">
                  {YEAR_OPTIONS.map((yr) => {
                    const active = allowedYears.includes(yr.value);
                    return (
                      <button
                        key={yr.value}
                        type="button"
                        onClick={() => toggleAllowedYear(yr.value)}
                        className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                          active
                            ? 'bg-primary text-white border-primary shadow-sm'
                            : 'bg-slate-50 dark:bg-slate-900 text-slate-500 border-slate-200 dark:border-slate-800'
                        }`}
                      >
                        {yr.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Branch Eligibility */}
              <div className="space-y-3 pt-2 border-t border-slate-200/10">
                <div className="flex items-center justify-between">
                  <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                    Branch Eligibility
                  </label>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setRestrictBranches(false)}
                      className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                        !restrictBranches
                          ? 'bg-primary text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                      }`}
                    >
                      All Branches
                    </button>
                    <button
                      type="button"
                      onClick={() => setRestrictBranches(true)}
                      className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                        restrictBranches
                          ? 'bg-primary text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                      }`}
                    >
                      Specific Branches
                    </button>
                  </div>
                </div>

                {restrictBranches && (
                  <div className="space-y-3 p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
                    <div className="flex flex-wrap gap-2">
                      {COMMON_BRANCHES.map((br) => {
                        const selected = allowedBranches.includes(br);
                        return (
                          <button
                            key={br}
                            type="button"
                            onClick={() => toggleBranch(br)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                              selected
                                ? 'bg-secondary text-white border-secondary'
                                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                            }`}
                          >
                            {br}
                          </button>
                        );
                      })}
                      {allowedBranches
                        .filter((br) => !COMMON_BRANCHES.includes(br))
                        .map((br) => (
                          <button
                            key={br}
                            type="button"
                            onClick={() => toggleBranch(br)}
                            className="px-3 py-1.5 rounded-lg text-xs font-bold border bg-secondary text-white border-secondary cursor-pointer"
                          >
                            {br} ×
                          </button>
                        ))}
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        placeholder="Add custom branch (e.g. CSIT)"
                        value={customBranchInput}
                        onChange={(e) => setCustomBranchInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddCustomBranch();
                          }
                        }}
                        className="flex-1 py-2 px-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-xs outline-none"
                      />
                      <Button type="button" variant="outline" size="sm" onClick={handleAddCustomBranch}>
                        Add Branch
                      </Button>
                    </div>
                  </div>
                )}
              </div>

              <Input
                label="Constraint Note for Students (Optional)"
                placeholder="e.g. Inter-branch teams allowed; each team must include one 4th year mentor."
                value={constraintNote}
                onChange={(e) => setConstraintNote(e.target.value)}
              />
            </Card>

            {/* Student Details Configuration Card */}
            <Card className="space-y-6">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-500">
                  <HiClipboardDocumentList className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-800 dark:text-white">Student Details to Collect</h3>
                  <p className="text-xs text-slate-500">Choose what participant details are captured during registration and included in CSV exports</p>
                </div>
              </div>

              {teamConfig.mode !== 'individual' && (
                <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
                  <div>
                    <p className="text-xs font-bold text-slate-800 dark:text-white">Extra Field Collection Scope</p>
                    <p className="text-[11px] text-slate-500">Core details (Name, Roll No, Branch, Year, Email) are collected for every team member.</p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setCollectFor('all')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                        collectFor === 'all' ? 'bg-primary text-white' : 'bg-white dark:bg-slate-800 text-slate-500'
                      }`}
                    >
                      Every Team Member
                    </button>
                    <button
                      type="button"
                      onClick={() => setCollectFor('leader')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                        collectFor === 'leader' ? 'bg-primary text-white' : 'bg-white dark:bg-slate-800 text-slate-500'
                      }`}
                    >
                      Leader Only
                    </button>
                  </div>
                </div>
              )}

              {/* Standard Fields */}
              <div className="space-y-2">
                <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">Standard Student Fields</label>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                  {[
                    { key: 'rollNo', label: 'Roll No', core: true },
                    { key: 'branch', label: 'Branch', core: true },
                    { key: 'year', label: 'Year', core: true },
                    { key: 'email', label: 'Email', core: true },
                    { key: 'phone', label: 'Phone', core: false },
                  ].map((item) => {
                    const locked = item.core;
                    const checked = locked || standardFields[item.key];
                    return (
                      <label
                        key={item.key}
                        className={`flex items-center gap-2 p-3 rounded-xl border text-xs font-semibold cursor-pointer ${
                          checked
                            ? 'border-primary/40 bg-primary/5 text-slate-800 dark:text-white'
                            : 'border-slate-200 dark:border-slate-800 text-slate-500'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={locked}
                          onChange={(e) =>
                            setStandardFields((prev) => ({ ...prev, [item.key]: e.target.checked }))
                          }
                          className="accent-primary"
                        />
                        <span>{item.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Custom Student Fields */}
              <div className="space-y-3 pt-2 border-t border-slate-200/10">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                    Additional Custom Fields ({customFields.length})
                  </label>
                  <button
                    type="button"
                    onClick={addBlankCustomField}
                    className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline cursor-pointer"
                  >
                    <HiPlus /> Add Custom Field
                  </button>
                </div>

                <div className="flex flex-wrap gap-2">
                  {CUSTOM_FIELD_PRESETS.map((preset) => (
                    <button
                      key={preset.key}
                      type="button"
                      onClick={() => addCustomFieldPreset(preset)}
                      className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-primary/10 hover:text-primary text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer transition-colors"
                    >
                      + {preset.label}
                    </button>
                  ))}
                </div>

                {customFields.length > 0 && (
                  <div className="space-y-3">
                    {customFields.map((cf, idx) => (
                      <div
                        key={idx}
                        className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-3"
                      >
                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
                          <div className="sm:col-span-5">
                            <input
                              type="text"
                              placeholder="Field label (e.g. GitHub URL)"
                              value={cf.label}
                              onChange={(e) => updateCustomField(idx, 'label', e.target.value)}
                              className="w-full py-2 px-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-xs outline-none focus:ring-2 focus:ring-primary"
                            />
                          </div>
                          <div className="sm:col-span-3">
                            <select
                              value={cf.type}
                              onChange={(e) => updateCustomField(idx, 'type', e.target.value)}
                              className="w-full py-2 px-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-xs outline-none"
                            >
                              <option value="text">Text</option>
                              <option value="number">Number</option>
                              <option value="url">URL</option>
                              <option value="email">Email</option>
                              <option value="select">Dropdown</option>
                            </select>
                          </div>
                          <div className="sm:col-span-3">
                            <label className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={cf.required}
                                onChange={(e) => updateCustomField(idx, 'required', e.target.checked)}
                                className="accent-primary"
                              />
                              Required field
                            </label>
                          </div>
                          <div className="sm:col-span-1 flex justify-end">
                            <button
                              type="button"
                              onClick={() => removeCustomField(idx)}
                              aria-label="Remove custom field"
                              className="p-2 rounded-lg text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                            >
                              <HiTrash className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        {cf.type === 'select' ? (
                          <input
                            type="text"
                            placeholder="Dropdown options separated by commas (e.g. S, M, L, XL)"
                            value={cf.optionsText}
                            onChange={(e) => updateCustomField(idx, 'optionsText', e.target.value)}
                            className="w-full py-2 px-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-xs outline-none"
                          />
                        ) : (
                          <input
                            type="text"
                            placeholder="Optional input placeholder"
                            value={cf.placeholder}
                            onChange={(e) => updateCustomField(idx, 'placeholder', e.target.value)}
                            className="w-full py-2 px-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-xs outline-none"
                          />
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </Card>
          </div>
        )}

        {/* STEP 4: Coordinators, Rules & Final Review */}
        {currentStep === 4 && (
          <div className="space-y-8">
            <Card className="space-y-6">
              <div className="flex justify-between items-center">
                <h3 className="font-bold text-slate-800 dark:text-white">Step 4 · Coordinators</h3>
                <button
                  type="button"
                  onClick={handleAddCoordinator}
                  className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline cursor-pointer"
                >
                  <HiPlus /> Add coordinator
                </button>
              </div>

              <div className="space-y-4">
                {coordinators.map((coord, idx) => (
                  <div key={idx} className="grid grid-cols-1 md:grid-cols-3 gap-4 pb-4 border-b border-slate-200/10 last:pb-0 last:border-b-0 relative">
                    <Input
                      label="Name"
                      value={coord.name}
                      onChange={(e) => handleCoordinatorChange(idx, 'name', e.target.value)}
                      required
                    />
                    <Input
                      label="Phone"
                      value={coord.phone}
                      onChange={(e) => handleCoordinatorChange(idx, 'phone', e.target.value)}
                      required
                    />
                    <div className="flex gap-2 items-end">
                      <Input
                        label="Email"
                        value={coord.email}
                        onChange={(e) => handleCoordinatorChange(idx, 'email', e.target.value)}
                      />
                      {coordinators.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveCoordinator(idx)}
                          className="p-3 mb-0.5 rounded-xl border border-rose-500/20 text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
                        >
                          <HiTrash />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </Card>

            <Card className="space-y-6">
              <div className="flex justify-between items-center">
                <h3 className="font-bold text-slate-800 dark:text-white">Event Rules</h3>
                <button
                  type="button"
                  onClick={handleAddRule}
                  className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline cursor-pointer"
                >
                  <HiPlus /> Add rule
                </button>
              </div>

              <div className="space-y-3">
                {rules.map((rule, idx) => (
                  <div key={idx} className="flex gap-3 items-center">
                    <span className="font-bold text-primary text-sm">{idx + 1}.</span>
                    <input
                      type="text"
                      placeholder="e.g. Bring college ID card and laptop."
                      value={rule}
                      onChange={(e) => handleRuleChange(idx, e.target.value)}
                      className="flex-1 py-3 px-4 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-white rounded-xl outline-none focus:ring-2 focus:ring-primary text-sm"
                    />
                    {rules.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveRule(idx)}
                        className="p-3 rounded-xl border border-rose-500/20 text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
                      >
                        <HiTrash />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </Card>

            {/* Participants Excel Sync Card */}
            <Card className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="font-bold text-slate-800 dark:text-white flex items-center gap-2">
                    <HiDocumentText className="w-5 h-5 text-emerald-500" />
                    Participants Excel Sheet Sync (Optional)
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Attach an Excel/CSV sheet (<code className="text-primary font-mono">Name, RollNo, Email, Branch, Year, Phone, TeamName, Status</code>) to automatically synchronize participants with event registrations &amp; student logins.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  loading={downloadingExcel}
                  onClick={handleDownloadParticipantsExcel}
                >
                  <HiArrowDownTray className="w-4 h-4 mr-1.5" />
                  {isEditMode ? 'Download Live Synced (.xlsx)' : 'Sample Template (.xlsx)'}
                </Button>
              </div>

              {existingExcelMeta?.fileName && (
                <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-700 dark:text-emerald-300 font-semibold flex flex-wrap items-center justify-between gap-2">
                  <span>
                    Last synced: <strong>{existingExcelMeta.fileName}</strong> ({existingExcelMeta.syncedCount} participants)
                  </span>
                  {existingExcelMeta.syncedAt && (
                    <span className="text-[11px] opacity-80">
                      {new Date(existingExcelMeta.syncedAt).toLocaleString()}
                    </span>
                  )}
                </div>
              )}

              {excelNotice && (
                <div className="p-3 rounded-xl bg-primary/10 border border-primary/20 text-xs text-primary font-semibold">
                  {excelNotice}
                </div>
              )}

              <input
                ref={excelInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={(e) => setParticipantsExcelFile(e.target.files?.[0] || null)}
                className="hidden"
              />

              <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
                <button
                  type="button"
                  onClick={() => excelInputRef.current?.click()}
                  className="flex-1 p-4 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-emerald-500/60 bg-slate-50/70 dark:bg-slate-900/50 flex items-center justify-center gap-3 text-center cursor-pointer transition-colors"
                >
                  <HiDocumentText className="w-6 h-6 text-emerald-500 flex-shrink-0" />
                  <div className="text-left">
                    <p className="text-xs font-bold text-slate-700 dark:text-white">
                      {participantsExcelFile
                        ? participantsExcelFile.name
                        : 'Choose Participants Excel / CSV File (.xlsx, .xls, .csv)'}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {participantsExcelFile
                        ? `${(participantsExcelFile.size / 1024).toFixed(1)} KB · Syncs on ${isEditMode ? 'Update Event' : 'Publish Event'}`
                        : 'New rows register automatically; existing participants update cleanly'}
                    </p>
                  </div>
                </button>

                {participantsExcelFile && (
                  <div className="flex items-center gap-2">
                    {isEditMode && (
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        loading={syncingExcelNow}
                        onClick={handleSyncExcelNow}
                      >
                        <HiArrowPath className="w-4 h-4 mr-1" />
                        Sync Now
                      </Button>
                    )}
                    <button
                      type="button"
                      onClick={() => setParticipantsExcelFile(null)}
                      className="p-2.5 rounded-xl border border-rose-500/20 text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                      title="Remove selected Excel file"
                    >
                      <HiXMark className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            </Card>

            {/* Review Summary */}
            <Card className="space-y-4 border border-primary/20 bg-primary/5">
              <h3 className="font-bold text-slate-800 dark:text-white">Ready to Publish · Summary</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
                <div>
                  <p className="text-slate-400 font-semibold uppercase">Event</p>
                  <p className="font-bold text-slate-800 dark:text-white mt-0.5">{formData.name || '—'}</p>
                  <p className="text-slate-500 capitalize">
                    {formData.category === 'other' ? customCategory : formData.category}
                  </p>
                </div>
                <div>
                  <p className="text-slate-400 font-semibold uppercase">Schedule &amp; Venue</p>
                  <p className="font-bold text-slate-800 dark:text-white mt-0.5">{formData.venue || '—'}</p>
                  <p className="text-slate-500">{formData.date} {formData.time ? `· ${formData.time}` : ''}</p>
                </div>
                <div>
                  <p className="text-slate-400 font-semibold uppercase">Participation &amp; Capacity</p>
                  <p className="font-bold text-slate-800 dark:text-white mt-0.5">{teamLabel}</p>
                  <p className="text-slate-500">Max {formData.maxParticipants} slots · ₹{formData.registrationFee || 0}</p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 pt-2">
                <Badge variant="primary">
                  Years: {allowedYears.map((y) => formatYearLabel(y)).join(', ')}
                </Badge>
                <Badge variant="secondary">
                  Branches: {restrictBranches && allowedBranches.length > 0 ? allowedBranches.join(', ') : 'All Branches'}
                </Badge>
                {yearRules.map((rule, i) => (
                  <Badge key={i} variant="warning">
                    {formatRuleLabel(rule)}
                  </Badge>
                ))}
                {customFields.length > 0 && (
                  <Badge variant="success">
                    +{customFields.length} Custom Student Field{customFields.length > 1 ? 's' : ''}
                  </Badge>
                )}
              </div>
            </Card>
          </div>
        )}

        {/* Step Navigation Footer */}
        <div className="flex items-center justify-between gap-4 pt-2">
          {currentStep > 1 ? (
            <Button type="button" variant="outline" onClick={handlePrevStep} className="px-6 py-3">
              <HiArrowLeft className="mr-1.5" /> Previous Step
            </Button>
          ) : (
            <div />
          )}

          {currentStep < STEPS.length ? (
            <Button type="button" variant="primary" onClick={handleNextStep} className="px-6 py-3">
              Next Step <HiArrowRight className="ml-1.5" />
            </Button>
          ) : (
            <Button type="submit" variant="primary" loading={loading} className="px-8 py-3">
              {isEditMode ? 'Update Event' : 'Publish Event'}
            </Button>
          )}
        </div>
      </form>
    </div>
  );
};

export default CreateEvent;
