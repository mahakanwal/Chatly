// Local development can override the hosted API in .env.
export const API_URL = (process.env.EXPO_PUBLIC_API_URL || 'https://chatly-utce.onrender.com').replace(/\/+$/, '');

export const APP_NAME = 'Chatly';

export const DEFAULT_COUNTRY_CODE = '+92';
