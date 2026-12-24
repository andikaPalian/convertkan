// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { describe, expect, it } from 'vitest';
import {
  convertStructuredData,
  jsonToXml,
  jsonToYaml,
  xmlToJson,
  xmlToYaml,
  yamlToJson,
  yamlToXml,
} from '../src';

describe('structured data engine (JSON <-> YAML <-> XML)', () => {
  it('round-trips nested JSON <-> YAML <-> XML cleanly', () => {
    const sample = JSON.stringify({
      app: 'Convertkan',
      local: true,
      version: 1.1,
      formats: ['xlsx', 'ods', 'yaml', 'xml'],
    });

    const yamlText = jsonToYaml(sample);
    expect(yamlText).toContain('app: Convertkan');
    expect(JSON.parse(yamlToJson(yamlText))).toEqual(JSON.parse(sample));

    const xmlText = jsonToXml(sample);
    expect(xmlText).toContain('<?xml version="1.0" encoding="UTF-8"?>');
    expect(xmlText).toContain('<app>Convertkan</app>');

    const fromXml = JSON.parse(xmlToJson(xmlText)) as { root: Record<string, unknown> };
    expect(fromXml.root.app).toBe('Convertkan');
    expect(fromXml.root.local).toBe(true);
    expect(fromXml.root.formats).toEqual(['xlsx', 'ods', 'yaml', 'xml']);

    expect(yamlToXml(yamlText)).toContain('<app>Convertkan</app>');
    expect(xmlToYaml(xmlText)).toContain('app: Convertkan');
    expect(convertStructuredData(sample, 'json', 'yaml')).toContain('local: true');
  });

  it('neutralizes XML entity expansion (XXE) declarations', () => {
    const evilXml =
      '<?xml version="1.0"?>' +
      '<!DOCTYPE foo [<!ENTITY xxe "SECRET_LEAK">]>' +
      '<root><data>&xxe;</data></root>';
    const parsed = JSON.parse(xmlToJson(evilXml)) as { root: { data: string } };
    expect(parsed.root.data).not.toContain('SECRET_LEAK');
  });

  it('strips prototype pollution keys (__proto__, constructor, prototype)', () => {
    const malicious = '{"__proto__":{"polluted":true},"constructor":"bad","safe":"ok"}';
    const asJson = JSON.parse(yamlToJson(jsonToYaml(malicious))) as Record<string, unknown>;
    expect(asJson.safe).toBe('ok');
    expect(Object.prototype.hasOwnProperty.call(asJson, '__proto__')).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(asJson, 'constructor')).toBe(false);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
});
