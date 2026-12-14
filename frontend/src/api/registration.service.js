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

export const bulkUpdateAttendance = (payload) =>
  api.patch('/registrations/bulk-attendance', payload);

export const allocateEventVenues = (eventId, payload) =>
  api.post(`/registrations/event/${eventId}/allocate-venues`, payload);

export const updateRegistrationVenue = (id, payload) =>
  api.patch(`/registrations/${id}/venue`, payload);

export const downloadVenueAllocationSheets = async (eventId, venue) => {
  const res = await api.get(`/registrations/event/${eventId}/venue-sheets`, {
    params: venue && venue !== 'all' ? { venue } : {},
    responseType: 'blob',
  });
  const disposition = res.headers?.['content-disposition'] || '';
  const match = disposition.match(/filename="?([^"]+)"?/i);
  const filename = match?.[1] || 'venue-allocation-sheets.xlsx';
  const blobUrl = URL.createObjectURL(
    new Blob([res.data], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    })
  );
  const link = document.createElement('a');
  link.href = blobUrl;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(blobUrl);
};

export const sendVenueDetailsToParticipants = (eventId, payload) =>
  api.post(`/registrations/event/${eventId}/send-venue-details`, payload);

export const checkInParticipant = (payloadOrTicketId) =>
  api.post(
    '/registrations/checkin',
    typeof payloadOrTicketId === 'string'
      ? { ticketId: payloadOrTicketId }
      : payloadOrTicketId
  );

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
