// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { index, route, type RouteConfig } from '@react-router/dev/routes';

export default [
  index('routes/root-redirect.tsx'),
  route(':lang', 'routes/lang-layout.tsx', [
    index('routes/home.tsx'),
    route('privacy', 'routes/privacy.tsx'),
    route('licenses', 'routes/licenses.tsx'),
    route('convert/:pair', 'routes/tool.tsx', { id: 'route-convert' }),
    route('compress/:slug', 'routes/tool.tsx', { id: 'route-compress' }),
    route('pdf/:tool', 'routes/tool.tsx', { id: 'route-pdf' }),
    route('tools/:tool', 'routes/tool.tsx', { id: 'route-tools' }),
    route('presets/:slug', 'routes/tool.tsx', { id: 'route-preset' }),
  ]),
] satisfies RouteConfig;
