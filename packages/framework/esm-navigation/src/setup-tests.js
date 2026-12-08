/* eslint-env node */
import { vi } from 'vitest';

global.window.egenBase = '/api';
global.window.spaBase = '/egen';
global.window.getEgenSpaBase = () => '/egen/';
