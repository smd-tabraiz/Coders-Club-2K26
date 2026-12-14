/**
 * event.service.js
 * Handles all event-related API calls.
 * Called by: Events.jsx, AdminEvents.jsx, CreateEvent.jsx, EventDetail.jsx
 */
import api from './axios';

// Get all events (public — no login needed)
export const getAllEvents = (params = {}) =>
  api.get('/events', { params });

// Get a single event by ID (public)
export const getEventById = (id) =>
  api.get(`/events/${id}`);

// Create a new event (admin/superadmin only)
// Accepts FormData for banner image upload
export const createEvent = (formData) =>
  api.post('/events', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });

// Update an existing event (admin/superadmin only)
export const updateEvent = (id, formData) =>
  api.put(`/events/${id}`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });

// Delete an event (admin/superadmin only)
export const deleteEvent = (id) =>
  api.delete(`/events/${id}`);

// Get analytics for a specific event (admin/superadmin only)
export const getEventAnalytics = (id) =>
  api.get(`/events/${id}/analytics`);

const triggerBlobDownload = (res, fallbackFilename) => {
  const disposition = res.headers?.['content-disposition'] || '';
  const match = disposition.match(/filename="?([^"]+)"?/i);
  const resolvedName = match?.[1] || fallbackFilename;
  const contentType =
    res.headers?.['content-type'] ||
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  const blobUrl = URL.createObjectURL(new Blob([res.data], { type: contentType }));
  const link = document.createElement('a');
  link.href = blobUrl;
  link.setAttribute('download', resolvedName);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(blobUrl);
};

export const downloadParticipantsTemplate = async () => {
  const res = await api.get('/events/participants-template', { responseType: 'blob' });
  triggerBlobDownload(res, 'event-participants-template.xlsx');
};

export const downloadEventParticipantsExcel = async (id, fallbackFilename = 'participants.xlsx') => {
  const res = await api.get(`/events/${id}/participants-excel`, { responseType: 'blob' });
  triggerBlobDownload(res, fallbackFilename);
};

export const syncEventParticipantsExcel = (id, formData) =>
  api.post(`/events/${id}/sync-excel`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
