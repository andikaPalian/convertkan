// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { expose } from 'comlink';
import { detectFormat } from '@convertkan/core';
import { extractZipBlob, zipCreateConverter } from './archive-zip';
import { convertStructuredData, csvToJson, jsonToCsv, srtToVtt, vttToSrt } from './data-engine';
import { convertDocx } from './docx-engine';
import { docxToPdf, markdownOrHtmlToPdf } from './doc-pdf-engine';
import { convertSpreadsheet, inspectSpreadsheet } from './spreadsheet-engine';

const jobs = {
  detect: (files: File[]) => Promise.all(files.map(detectFormat)),
  async zip(files: File[]) {
    const [blob] = await zipCreateConverter.run(files, {}, () => {});
    return blob!;
  },
  extractZipBlob,
  convertStructuredData,
  csvToJson,
  jsonToCsv,
  srtToVtt,
  vttToSrt,
  convertDocx,
  docxToPdf,
  markdownOrHtmlToPdf,
  inspectSpreadsheet,
  convertSpreadsheet,
};

export type LocalJobs = typeof jobs;
expose(jobs);
