'use client';

import { useState } from 'react';

/**
 * Which Settings view the client/seller dashboard shows (personal | security). The forms
 * themselves live in components/settings/ and keep their own state.
 */
export default function useSettings() {
  const [settingsView, setSettingsView] = useState('personal');
  return { settingsView, setSettingsView };
}
