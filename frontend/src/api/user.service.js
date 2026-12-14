/**
 * user.service.js
 * Handles all user management API calls.
 */
import api from './axios';

export const getAllUsers = (params = {}) =>
  api.get('/users', { params });

export const getUserById = (id) =>
  api.get(`/users/${id}`);

export const updateUser = (id, data) =>
  api.put(`/users/${id}`, data);

export const uploadUserPhoto = (id, formData) =>
  api.patch(`/users/${id}/photo`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });

export const deleteUser = (id) =>
  api.delete(`/users/${id}`);

export const changeUserRole = (id, role) =>
  api.patch(`/users/${id}/role`, { role });

export const addAdmin = (data) =>
  api.post('/users/add-admin', data);

export const toggleUserActive = (id) =>
  api.patch(`/users/${id}/toggle-active`);

export const searchUsers = (query) =>
  api.get('/users/search', { params: { q: query } });

export const getLeaderboard = (limit = 50) =>
  api.get('/users/leaderboard', { params: { limit } });
