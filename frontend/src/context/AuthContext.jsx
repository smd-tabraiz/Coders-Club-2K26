import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { loginUser, registerUser, getMe } from '../api/auth.service';
import { updateUser, uploadUserPhoto } from '../api/user.service';

const AuthContext = createContext();

/**
 * ROLE HIERARCHY (backend enforced):
 * - superadmin : Permanently locked superadmin role.
 * - admin      : Created by superadmin or admin via Add Admin.
 * - member     : Club member with view-only access to admin data.
 * - student    : Default role after registration. Personal dashboard only.
 */
export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => {
    try {
      const saved = sessionStorage.getItem('user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [token, setToken] = useState(() => sessionStorage.getItem('token') || null);
  const [loading, setLoading] = useState(true);

  const _saveSession = useCallback((tok, userData) => {
    sessionStorage.setItem('token', tok);
    sessionStorage.setItem('user', JSON.stringify(userData));
    setToken(tok);
    setUser(userData);
  }, []);

  const _clearSession = useCallback(() => {
    sessionStorage.removeItem('token');
    sessionStorage.removeItem('user');
    setToken(null);
    setUser(null);
  }, []);

  // On app start: validate saved token with the backend
  useEffect(() => {
    let active = true;
    const validateToken = async () => {
      if (!token) {
        if (active) setLoading(false);
        return;
      }
      try {
        const res = await getMe();
        if (!active) return;
        const userData = res.data.data;
        setUser(userData);
        sessionStorage.setItem('user', JSON.stringify(userData));
      } catch {
        if (active) _clearSession();
      } finally {
        if (active) setLoading(false);
      }
    };
    validateToken();
    return () => {
      active = false;
    };
  }, [token, _clearSession]);

  const login = async (email, password) => {
    try {
      const res = await loginUser(email, password);
      const { token: newToken, data } = res.data;
      _saveSession(newToken, data);
      return { success: true };
    } catch (err) {
      let message;
      if (!err.response) {
        message =
          'Cannot connect to the backend server. Please verify VITE_API_URL and backend CORS (CLIENT_URL).';
      } else if (err.response.data?.message) {
        message = err.response.data.message;
      } else if (err.response.status === 401) {
        message = 'Wrong email or password. Please check your credentials.';
      } else {
        message = `Unable to sign in (HTTP ${err.response.status}). Please check backend API configuration.`;
      }
      return { success: false, message };
    }
  };

  const register = async (formData) => {
    try {
      const res = await registerUser(formData);
      const { token: newToken, data } = res.data;
      _saveSession(newToken, data);
      return { success: true };
    } catch (err) {
      const message = !err.response
        ? 'Cannot connect to the backend server. Please verify VITE_API_URL and backend CORS (CLIENT_URL).'
        : err.response.data?.message || 'Registration failed. Please try again.';
      return { success: false, message };
    }
  };

  const logout = () => {
    _clearSession();
  };

  const refreshUser = async () => {
    try {
      const res = await getMe();
      const userData = res.data.data;
      setUser(userData);
      sessionStorage.setItem('user', JSON.stringify(userData));
      return userData;
    } catch {
      return null;
    }
  };

  const updateProfile = async (profileData) => {
    if (!user?._id) {
      return { success: false, message: 'No active user session' };
    }
    try {
      const res = await updateUser(user._id, profileData);
      const updated = res.data.data;
      setUser(updated);
      sessionStorage.setItem('user', JSON.stringify(updated));
      return { success: true, data: updated };
    } catch (err) {
      return {
        success: false,
        message: err.response?.data?.message || 'Failed to update profile',
      };
    }
  };

  const updateProfilePhoto = async (file) => {
    if (!user?._id) {
      return { success: false, message: 'No active user session' };
    }
    try {
      const formData = new FormData();
      formData.append('photo', file);
      const res = await uploadUserPhoto(user._id, formData);
      const updated = res.data.data;
      setUser(updated);
      sessionStorage.setItem('user', JSON.stringify(updated));
      return { success: true, data: updated };
    } catch (err) {
      return {
        success: false,
        message: err.response?.data?.message || 'Failed to upload profile photo',
      };
    }
  };

  const can = {
    editContent: ['superadmin', 'admin'].includes(user?.role),
    deleteAdmin: user?.role === 'superadmin',
    addAdmin: ['superadmin', 'admin'].includes(user?.role),
    viewAdminPanel: ['superadmin', 'admin', 'member'].includes(user?.role),
    manageGallery: ['superadmin', 'admin', 'member'].includes(user?.role),
    manageTeams: ['superadmin', 'admin', 'member'].includes(user?.role),
    manageSystem: user?.role === 'superadmin',
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        login,
        register,
        logout,
        refreshUser,
        updateProfile,
        updateProfilePhoto,
        can,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => useContext(AuthContext);
