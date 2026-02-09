import { NextRequest, NextResponse } from 'next/server'
import {
  getAllSchedules,
  getScheduleById,
  createSchedule,
  updateSchedule,
  deleteSchedule,
  getExecutionLogs,
  recordExecution,
  calculateNextRun,
} from '@/lib/scheduler'

/**
 * GET /api/schedules
 * Returns all schedules. Optionally filter by ID with ?id=xxx
 * Returns execution logs with ?logs=true&schedule_id=xxx
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const id = searchParams.get('id')
    const logsParam = searchParams.get('logs')
    const scheduleIdForLogs = searchParams.get('schedule_id')

    // Return execution logs
    if (logsParam === 'true') {
      const logs = getExecutionLogs(scheduleIdForLogs || undefined, 20)
      return NextResponse.json({ success: true, logs, count: logs.length })
    }

    // Return single schedule
    if (id) {
      const schedule = getScheduleById(id)
      if (!schedule) {
        return NextResponse.json(
          { success: false, error: `Schedule ${id} not found` },
          { status: 404 }
        )
      }
      return NextResponse.json({ success: true, schedule })
    }

    // Return all schedules
    const schedules = getAllSchedules()
    return NextResponse.json({ success: true, schedules, count: schedules.length })
  } catch (error) {
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Server error' },
      { status: 500 }
    )
  }
}

/**
 * POST /api/schedules
 * Create a new schedule
 * Body: { name, description?, cron_expression, timezone?, enabled? }
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { name, description, cron_expression, timezone, enabled } = body

    if (!name || !cron_expression) {
      return NextResponse.json(
        { success: false, error: 'name and cron_expression are required' },
        { status: 400 }
      )
    }

    // Validate cron expression (basic check: 5 parts)
    const parts = cron_expression.trim().split(/\s+/)
    if (parts.length !== 5) {
      return NextResponse.json(
        { success: false, error: 'Invalid cron expression. Expected 5 parts: minute hour day-of-month month day-of-week' },
        { status: 400 }
      )
    }

    const schedule = createSchedule({
      name,
      description,
      cron_expression,
      timezone,
      enabled,
    })

    return NextResponse.json({ success: true, schedule }, { status: 201 })
  } catch (error) {
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Server error' },
      { status: 500 }
    )
  }
}

/**
 * PUT /api/schedules
 * Update an existing schedule
 * Body: { id, name?, description?, cron_expression?, timezone?, enabled? }
 */
export async function PUT(request: NextRequest) {
  try {
    const body = await request.json()
    const { id, ...updates } = body

    if (!id) {
      return NextResponse.json(
        { success: false, error: 'id is required' },
        { status: 400 }
      )
    }

    if (updates.cron_expression) {
      const parts = updates.cron_expression.trim().split(/\s+/)
      if (parts.length !== 5) {
        return NextResponse.json(
          { success: false, error: 'Invalid cron expression. Expected 5 parts.' },
          { status: 400 }
        )
      }
    }

    const schedule = updateSchedule(id, updates)

    if (!schedule) {
      return NextResponse.json(
        { success: false, error: `Schedule ${id} not found` },
        { status: 404 }
      )
    }

    return NextResponse.json({ success: true, schedule })
  } catch (error) {
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Server error' },
      { status: 500 }
    )
  }
}

/**
 * DELETE /api/schedules
 * Delete a schedule
 * Body: { id }
 */
export async function DELETE(request: NextRequest) {
  try {
    const body = await request.json()
    const { id } = body

    if (!id) {
      return NextResponse.json(
        { success: false, error: 'id is required' },
        { status: 400 }
      )
    }

    const deleted = deleteSchedule(id)

    if (!deleted) {
      return NextResponse.json(
        { success: false, error: `Schedule ${id} not found` },
        { status: 404 }
      )
    }

    return NextResponse.json({ success: true, message: `Schedule ${id} deleted` })
  } catch (error) {
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Server error' },
      { status: 500 }
    )
  }
}
