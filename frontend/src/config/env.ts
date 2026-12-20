export const ENV = {
  API_BASE_URL: (import.meta.env.VITE_API_BASE_URL || '/api/v1').replace(/\/$/, ''),
  APP_NAME: import.meta.env.VITE_APP_NAME || 'Kygon Management System',
};

