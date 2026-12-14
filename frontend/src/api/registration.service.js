/**
 * registration.service.js
 * Handles student event registration API calls & CSV export.
 */
import api from './axios';

export const getAllRegistrations = (params = {}) =>
  api.get('/registrations', { params });

export const getRegistrationsByEvent = (eventId) =>
  api.get('/registrations', { params: { event: eventId } });

export const getMyRegistrations = () =>
  api.get('/registrations/my');

export const registerForEvent = (eventId, payload = {}) =>
  api.post('/registrations', { event: eventId, ...payload });

export const updateRegistrationStatus = (id, status) =>
  api.patch(`/registrations/${id}/status`, { status });

export const checkInParticipant = (ticketId) =>
  api.post('/registrations/checkin', { ticketId });

export const submitFeedback = (id, feedback) =>
  api.post(`/registrations/${id}/feedback`, feedback);

export const cancelRegistration = (id) =>
  api.delete(`/registrations/${id}`);

export const downloadRegistrationsCsv = async (params = {}, fallbackFilename = 'registrations.csv') => {
  const res = await api.get('/registrations/export', {
    params,
    responseType: 'blob',
  });

  const disposition = res.headers?.['content-disposition'] || '';
  const match = disposition.match(/filename="?([^"]+)"?/i);
  const filename = match?.[1] || fallbackFilename;

  const blobUrl = URL.createObjectURL(new Blob([res.data], { type: 'text/csv;charset=utf-8;' }));
  const link = document.createElement('a');
  link.href = blobUrl;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(blobUrl);
};
