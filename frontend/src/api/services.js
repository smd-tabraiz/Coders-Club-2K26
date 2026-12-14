/**
 * services.js
 * Handles notifications, gallery, teams, analytics, settings, certificates, and contact API calls.
 */
import api from './axios';

// Notifications
export const getNotifications = () =>
  api.get('/notifications');

export const getSentBroadcasts = () =>
  api.get('/notifications/sent');

export const sendNotification = (data) =>
  api.post('/notifications', data);

export const updateBroadcast = (broadcastId, data) =>
  api.put(`/notifications/broadcast/${broadcastId}`, data);

export const deleteBroadcast = (broadcastId) =>
  api.delete(`/notifications/broadcast/${broadcastId}`);

export const markAsRead = (id) =>
  api.put(`/notifications/${id}/read`);

export const markAllAsRead = () =>
  api.put('/notifications/mark-all-read');

export const deleteNotification = (id) =>
  api.delete(`/notifications/${id}`);

// Gallery
export const getGallery = (params = {}) =>
  api.get('/gallery', { params });

export const uploadPhoto = (formData) =>
  api.post('/gallery/upload', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });

export const updatePhoto = (id, data) =>
  api.put(`/gallery/${id}`, data, data instanceof FormData
    ? { headers: { 'Content-Type': 'multipart/form-data' } }
    : undefined);

export const deletePhoto = (id) =>
  api.delete(`/gallery/${id}`);

// Teams
export const getTeams = () =>
  api.get('/teams');

export const getTeamBatch = (batch) =>
  api.get(`/teams/${batch}`);

export const createTeam = (data) =>
  api.post('/teams', data, data instanceof FormData
    ? { headers: { 'Content-Type': 'multipart/form-data' } }
    : undefined);

export const updateTeam = (batch, data) =>
  api.put(`/teams/${batch}`, data, data instanceof FormData
    ? { headers: { 'Content-Type': 'multipart/form-data' } }
    : undefined);

export const deleteTeam = (batch) =>
  api.delete(`/teams/${batch}`);

export const addTeamMember = (batch, data) =>
  api.post(`/teams/${batch}/member`, data, data instanceof FormData
    ? { headers: { 'Content-Type': 'multipart/form-data' } }
    : undefined);

export const updateTeamMember = (batch, memberId, data) =>
  api.put(`/teams/${batch}/member/${memberId}`, data, data instanceof FormData
    ? { headers: { 'Content-Type': 'multipart/form-data' } }
    : undefined);

export const removeTeamMember = (batch, memberId) =>
  api.delete(`/teams/${batch}/member/${memberId}`);

// Analytics
export const getPublicStats = () =>
  api.get('/analytics/public-stats');

export const getAnalytics = () =>
  api.get('/analytics/overview');

export const getAnalyticsOverview = () =>
  api.get('/analytics/overview');

export const getMemberGrowth = (year) =>
  api.get('/analytics/member-growth', { params: year ? { year } : {} });

export const getEventStats = () =>
  api.get('/analytics/events');

export const getRevenueStats = (year) =>
  api.get('/analytics/revenue', { params: year ? { year } : {} });

// Settings & Site Content
export const getPublicSettings = () =>
  api.get('/settings/public');

export const getSettings = () =>
  api.get('/settings');

export const updateSettings = (data) =>
  api.put('/settings', data);

export const uploadLandingBanner = (formData) =>
  api.post('/settings/upload-banner', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });

export const verifyEmailTransport = (data = {}) =>
  api.post('/settings/verify-email', data);

export const sendTestEmail = (data = {}) =>
  api.post('/settings/test-email', data);

// Contact
export const sendContactMessage = (data) =>
  api.post('/contact', data);

export const getMyContactMessages = () =>
  api.get('/contact/my');

export const getContactMessages = () =>
  api.get('/contact/messages');

export const updateContactMessage = (id, data) =>
  api.patch(`/contact/messages/${id}`, data);

export const deleteContactMessage = (id) =>
  api.delete(`/contact/messages/${id}`);

// Certificates
export const getMyCertificates = () =>
  api.get('/certificates/my');

export const getAllCertificates = () =>
  api.get('/certificates');

export const getEventCertificateAttendees = (eventId) =>
  api.get(`/certificates/event/${eventId}/attendees`);

export const downloadCertificateMappingTemplate = async (eventId, filename = 'attended-mapping.xlsx') => {
  const res = await api.get(`/certificates/event/${eventId}/mapping-template`, {
    responseType: 'blob',
  });
  const disposition = res.headers?.['content-disposition'] || '';
  const match = disposition.match(/filename="?([^"]+)"?/i);
  const resolvedName = match?.[1] || filename;
  const blobUrl = URL.createObjectURL(new Blob([res.data]));
  const link = document.createElement('a');
  link.href = blobUrl;
  link.setAttribute('download', resolvedName);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(blobUrl);
};

export const bulkPrepareCertificates = (formData) =>
  api.post('/certificates/bulk-prepare', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });

export const sendCertificateBatch = (bulkJobId, payload) =>
  api.post(`/certificates/bulk-send/${bulkJobId}`, payload);

export const downloadRenamedCertificatesZip = async (bulkJobId) => {
  const res = await api.get(`/certificates/bulk-job/${bulkJobId}/renamed-zip`, {
    responseType: 'blob',
  });
  const blobUrl = URL.createObjectURL(new Blob([res.data], { type: 'application/zip' }));
  const link = document.createElement('a');
  link.href = blobUrl;
  link.setAttribute('download', `renamed-certificates-${bulkJobId.slice(0, 8)}.zip`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(blobUrl);
};

export const downloadCertificateFile = async (id, fallbackFilename = 'certificate.pdf') => {
  const res = await api.get(`/certificates/${id}/download`, {
    responseType: 'blob',
  });
  const disposition = res.headers?.['content-disposition'] || '';
  const match = disposition.match(/filename="?([^"]+)"?/i);
  const resolvedName = match?.[1] || fallbackFilename;
  const contentType = res.headers?.['content-type'] || 'application/octet-stream';
  const blobUrl = URL.createObjectURL(new Blob([res.data], { type: contentType }));
  const link = document.createElement('a');
  link.href = blobUrl;
  link.setAttribute('download', resolvedName);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(blobUrl);
};

export const createCertificate = (data) =>
  api.post(
    '/certificates',
    data,
    data instanceof FormData ? { headers: { 'Content-Type': 'multipart/form-data' } } : undefined
  );

export const updateCertificate = (id, data) =>
  api.put(
    `/certificates/${id}`,
    data,
    data instanceof FormData ? { headers: { 'Content-Type': 'multipart/form-data' } } : undefined
  );

export const deleteCertificate = (id) =>
  api.delete(`/certificates/${id}`);
