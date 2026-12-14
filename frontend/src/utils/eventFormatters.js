export const formatYearLabel = (y) => {
  const num = Number(y);
  if (num === 1) return '1st Year';
  if (num === 2) return '2nd Year';
  if (num === 3) return '3rd Year';
  if (num === 4) return '4th Year';
  return `Year ${num}`;
};

export const formatRuleLabel = (rule) => {
  const prefix = rule.ruleType === 'min' ? 'At least' : rule.ruleType === 'max' ? 'At most' : 'Exactly';
  return `${prefix} ${rule.count} × ${formatYearLabel(rule.year)}`;
};
