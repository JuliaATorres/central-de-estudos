import { ApiError, CLIENT_ID, LabSession, labUrl, realMode } from './api.ts'
import { isCatalog, type Material } from './catalog.ts'

export { labUrl, realMode, LabSession, CLIENT_ID }

export type IntegrationStatus = { drive: string; notebooklm: string; ready: boolean }
export type Job = { id: string; status: 'queued' | 'running' | 'completed' | 'interrupted' | 'failed'; result?: Record<string, unknown>; error?: { code?: string } }