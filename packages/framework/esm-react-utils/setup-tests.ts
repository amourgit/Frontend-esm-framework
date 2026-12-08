import { afterEach, vi } from 'vitest';
import type {} from '@egen-civitas/esm-globals';
import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';

global.window.egenBase = '/api';
global.window.spaBase = '/egen';
global.window.getEgenSpaBase = () => '/egen/';

vi.mock('@egen-civitas/esm-navigation', async () => {
  const actual = await vi.importActual('@egen-civitas/esm-navigation');

  return {
    ...actual,
    navigate: vi.fn(),
  };
});

afterEach(cleanup);
