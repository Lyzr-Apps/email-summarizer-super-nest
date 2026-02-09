import { NextRequest, NextResponse } from 'next/server'
import parseLLMJson from '@/lib/jsonParser'

const LYZR_API_URL = 'https://agent-prod.studio.lyzr.ai/v3/inference/chat/'
const LYZR_API_KEY = process.env.LYZR_API_KEY || ''
const CRON_SECRET = process.env.CRON_SECRET || 'email-summary-cron-token-2024'

const AGENT_ID = '698a5b7cafc4ab6819a41108'
const AGENT_MESSAGE = 'Fetch my last 10 emails and generate a daily summary'

function generateUUID(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
    const r = (Math.random() * 16) | 0
    const v = c === 'x' ? r : (r & 0x3) | 0x8
    return v.toString(16)
  })
}

interface NormalizedAgentResponse {
  status: 'success' | 'error'
  result: Record<string, any>
  message?: string
  metadata?: {
    agent_name?: string
    timestamp?: string
    [key: string]: any
  }
}

function normalizeResponse(parsed: any): NormalizedAgentResponse {
  if (!parsed) {
    return { status: 'error', result: {}, message: 'Empty response from agent' }
  }
  if (typeof parsed === 'string') {
    return { status: 'success', result: { text: parsed }, message: parsed }
  }
  if (typeof parsed !== 'object') {
    return { status: 'success', result: { value: parsed }, message: String(parsed) }
  }
  if ('status' in parsed && 'result' in parsed) {
    return {
      status: parsed.status === 'error' ? 'error' : 'success',
      result: parsed.result || {},
      message: parsed.message,
      metadata: parsed.metadata,
    }
  }
  if ('status' in parsed) {
    const { status, message, metadata, ...rest } = parsed
    return {
      status: status === 'error' ? 'error' : 'success',
      result: Object.keys(rest).length > 0 ? rest : {},
      message,
      metadata,
    }
  }
  if ('result' in parsed) {
    return { status: 'success', result: parsed.result, message: parsed.message, metadata: parsed.metadata }
  }
  if ('message' in parsed && typeof parsed.message === 'string') {
    return { status: 'success', result: { text: parsed.message }, message: parsed.message }
  }
  if ('response' in parsed) {
    return normalizeResponse(parsed.response)
  }
  return { status: 'success', result: parsed, message: undefined, metadata: undefined }
}

// In-memory execution log (persists within the server process lifetime)
const executionLog: Array<{
  timestamp: string
  status: 'success' | 'error'
  message: string
  duration_ms: number
}> = []

/**
 * GET /api/cron/email-summary
 * Triggered by external cron services (Vercel Cron, GitHub Actions, curl, etc.)
 * Requires Authorization header with Bearer token matching CRON_SECRET
 */
export async function GET(request: NextRequest) {
  const startTime = Date.now()

  // Auth check
  const authHeader = request.headers.get('authorization')
  const token = authHeader?.replace('Bearer ', '')

  if (token !== CRON_SECRET) {
    return NextResponse.json(
      { success: false, error: 'Unauthorized. Provide valid Bearer token.' },
      { status: 401 }
    )
  }

  if (!LYZR_API_KEY) {
    return NextResponse.json(
      { success: false, error: 'LYZR_API_KEY not configured on server' },
      { status: 500 }
    )
  }

  try {
    const userId = `cron-user-${generateUUID()}`
    const sessionId = `${AGENT_ID}-cron-${generateUUID().substring(0, 12)}`

    const payload = {
      message: AGENT_MESSAGE,
      agent_id: AGENT_ID,
      user_id: userId,
      session_id: sessionId,
    }

    const response = await fetch(LYZR_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': LYZR_API_KEY,
      },
      body: JSON.stringify(payload),
    })

    const rawText = await response.text()
    const duration = Date.now() - startTime

    if (response.ok) {
      const parsed = parseLLMJson(rawText)

      if (parsed?.success === false && parsed?.error) {
        const logEntry = {
          timestamp: new Date().toISOString(),
          status: 'error' as const,
          message: parsed.error,
          duration_ms: duration,
        }
        executionLog.unshift(logEntry)
        if (executionLog.length > 50) executionLog.pop()

        return NextResponse.json({
          success: false,
          error: parsed.error,
          execution: logEntry,
        })
      }

      const normalized = normalizeResponse(parsed)

      const logEntry = {
        timestamp: new Date().toISOString(),
        status: 'success' as const,
        message: `Email summary generated successfully. Agent returned status: ${normalized.status}`,
        duration_ms: duration,
      }
      executionLog.unshift(logEntry)
      if (executionLog.length > 50) executionLog.pop()

      return NextResponse.json({
        success: true,
        response: normalized,
        agent_id: AGENT_ID,
        user_id: userId,
        session_id: sessionId,
        execution: logEntry,
      })
    } else {
      let errorMsg = `Lyzr API returned status ${response.status}`
      try {
        const errorData = parseLLMJson(rawText) || JSON.parse(rawText)
        errorMsg = errorData?.error || errorData?.message || errorMsg
      } catch {}

      const logEntry = {
        timestamp: new Date().toISOString(),
        status: 'error' as const,
        message: errorMsg,
        duration_ms: duration,
      }
      executionLog.unshift(logEntry)
      if (executionLog.length > 50) executionLog.pop()

      return NextResponse.json(
        { success: false, error: errorMsg, execution: logEntry },
        { status: response.status }
      )
    }
  } catch (error) {
    const duration = Date.now() - startTime
    const errorMsg = error instanceof Error ? error.message : 'Server error'

    const logEntry = {
      timestamp: new Date().toISOString(),
      status: 'error' as const,
      message: errorMsg,
      duration_ms: duration,
    }
    executionLog.unshift(logEntry)
    if (executionLog.length > 50) executionLog.pop()

    return NextResponse.json(
      { success: false, error: errorMsg, execution: logEntry },
      { status: 500 }
    )
  }
}

/**
 * POST /api/cron/email-summary
 * Same as GET but accepts POST requests (some cron services use POST)
 */
export async function POST(request: NextRequest) {
  return GET(request)
}
