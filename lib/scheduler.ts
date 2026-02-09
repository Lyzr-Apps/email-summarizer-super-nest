/**
 * Server-side Scheduler Engine
 *
 * Manages schedule configurations stored in-memory (can be extended to use a database).
 * Each schedule defines when the cron endpoint should be triggered.
 *
 * In a production environment, schedules would be persisted to a database and
 * an external cron service (Vercel Cron, AWS EventBridge, GitHub Actions) would
 * read the schedule config and trigger the /api/cron/email-summary endpoint.
 *
 * For this implementation, we also provide an in-process interval-based scheduler
 * that runs within the Next.js server process itself (suitable for long-running servers).
 */

export interface Schedule {
  id: string
  name: string
  description: string
  enabled: boolean
  /** Cron expression (e.g., "0 4 * * *" for daily at 4:00 AM) */
  cron_expression: string
  /** Human-readable description of the timing */
  frequency_label: string
  /** Timezone for the schedule */
  timezone: string
  /** ISO timestamp of last execution */
  last_run: string | null
  /** ISO timestamp of next planned execution */
  next_run: string | null
  /** Status of last execution */
  last_status: 'success' | 'error' | 'pending' | null
  /** ISO timestamp when the schedule was created */
  created_at: string
  /** ISO timestamp when the schedule was last updated */
  updated_at: string
}

export interface ExecutionLog {
  id: string
  schedule_id: string
  timestamp: string
  status: 'success' | 'error'
  message: string
  duration_ms: number
}

function generateId(): string {
  return `sch_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 8)}`
}

function generateLogId(): string {
  return `log_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 8)}`
}

/**
 * Parse a simple cron expression and calculate the next run time.
 * Supports: "M H * * *" (daily), "M H * * D" (weekly), "M H D * *" (monthly)
 */
export function calculateNextRun(cronExpression: string, timezone: string): Date {
  const parts = cronExpression.trim().split(/\s+/)
  if (parts.length !== 5) {
    // Default to next hour if invalid
    const next = new Date()
    next.setMinutes(0, 0, 0)
    next.setHours(next.getHours() + 1)
    return next
  }

  const [minuteStr, hourStr, dayOfMonthStr, , dayOfWeekStr] = parts
  const minute = minuteStr === '*' ? 0 : parseInt(minuteStr, 10)
  const hour = hourStr === '*' ? 0 : parseInt(hourStr, 10)

  const now = new Date()
  const next = new Date()
  next.setSeconds(0, 0)
  next.setMinutes(minute)
  next.setHours(hour)

  if (dayOfWeekStr !== '*') {
    // Weekly schedule
    const targetDay = parseInt(dayOfWeekStr, 10) // 0 = Sunday
    const currentDay = now.getDay()
    let daysUntil = targetDay - currentDay
    if (daysUntil < 0 || (daysUntil === 0 && now >= next)) {
      daysUntil += 7
    }
    next.setDate(now.getDate() + daysUntil)
  } else if (dayOfMonthStr !== '*') {
    // Monthly schedule
    const targetDate = parseInt(dayOfMonthStr, 10)
    next.setDate(targetDate)
    if (now >= next) {
      next.setMonth(next.getMonth() + 1)
    }
  } else {
    // Daily schedule
    if (now >= next) {
      next.setDate(next.getDate() + 1)
    }
  }

  return next
}

/**
 * Generate a human-readable label from a cron expression
 */
export function cronToLabel(cronExpression: string): string {
  const parts = cronExpression.trim().split(/\s+/)
  if (parts.length !== 5) return 'Custom schedule'

  const [minuteStr, hourStr, dayOfMonthStr, , dayOfWeekStr] = parts
  const minute = minuteStr === '*' ? 0 : parseInt(minuteStr, 10)
  const hour = hourStr === '*' ? 0 : parseInt(hourStr, 10)

  const timeStr = `${hour.toString().padStart(2, '0')}:${minute.toString().padStart(2, '0')}`
  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

  if (dayOfWeekStr !== '*') {
    const dayName = days[parseInt(dayOfWeekStr, 10)] || 'Unknown'
    return `Every ${dayName} at ${timeStr}`
  }
  if (dayOfMonthStr !== '*') {
    return `Monthly on day ${dayOfMonthStr} at ${timeStr}`
  }
  return `Daily at ${timeStr}`
}

// -------- In-Memory Store --------

const schedules: Map<string, Schedule> = new Map()
const logs: ExecutionLog[] = []

// Initialize with a default schedule
const defaultId = 'sch_default_email'
const defaultSchedule: Schedule = {
  id: defaultId,
  name: 'Daily Email Summary',
  description: 'Fetch and summarize the last 10 emails from Gmail every day at 4:00 AM IST',
  enabled: true,
  cron_expression: '0 4 * * *',
  frequency_label: 'Daily at 04:00',
  timezone: 'Asia/Kolkata',
  last_run: null,
  next_run: calculateNextRun('0 4 * * *', 'Asia/Kolkata').toISOString(),
  last_status: null,
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
}
schedules.set(defaultId, defaultSchedule)

// -------- CRUD Operations --------

export function getAllSchedules(): Schedule[] {
  return Array.from(schedules.values()).sort(
    (a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
  )
}

export function getScheduleById(id: string): Schedule | null {
  return schedules.get(id) || null
}

export function createSchedule(input: {
  name: string
  description?: string
  cron_expression: string
  timezone?: string
  enabled?: boolean
}): Schedule {
  const id = generateId()
  const tz = input.timezone || 'Asia/Kolkata'
  const schedule: Schedule = {
    id,
    name: input.name,
    description: input.description || '',
    enabled: input.enabled !== false,
    cron_expression: input.cron_expression,
    frequency_label: cronToLabel(input.cron_expression),
    timezone: tz,
    last_run: null,
    next_run: calculateNextRun(input.cron_expression, tz).toISOString(),
    last_status: null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }
  schedules.set(id, schedule)
  return schedule
}

export function updateSchedule(
  id: string,
  updates: Partial<Pick<Schedule, 'name' | 'description' | 'cron_expression' | 'timezone' | 'enabled'>>
): Schedule | null {
  const existing = schedules.get(id)
  if (!existing) return null

  const updated: Schedule = { ...existing, ...updates, updated_at: new Date().toISOString() }

  if (updates.cron_expression) {
    updated.frequency_label = cronToLabel(updates.cron_expression)
    updated.next_run = calculateNextRun(updates.cron_expression, updated.timezone).toISOString()
  }

  schedules.set(id, updated)
  return updated
}

export function deleteSchedule(id: string): boolean {
  return schedules.delete(id)
}

export function recordExecution(
  scheduleId: string,
  status: 'success' | 'error',
  message: string,
  durationMs: number
): void {
  const schedule = schedules.get(scheduleId)
  if (schedule) {
    schedule.last_run = new Date().toISOString()
    schedule.last_status = status
    schedule.next_run = calculateNextRun(schedule.cron_expression, schedule.timezone).toISOString()
    schedule.updated_at = new Date().toISOString()
    schedules.set(scheduleId, schedule)
  }

  const logEntry: ExecutionLog = {
    id: generateLogId(),
    schedule_id: scheduleId,
    timestamp: new Date().toISOString(),
    status,
    message,
    duration_ms: durationMs,
  }
  logs.unshift(logEntry)
  if (logs.length > 100) logs.pop()
}

export function getExecutionLogs(scheduleId?: string, limit = 20): ExecutionLog[] {
  const filtered = scheduleId ? logs.filter((l) => l.schedule_id === scheduleId) : logs
  return filtered.slice(0, limit)
}

// -------- In-Process Timer (optional, for long-running servers) --------

let inProcessTimer: NodeJS.Timeout | null = null

/**
 * Start an in-process interval that checks schedules every minute
 * and triggers the cron endpoint when a schedule is due.
 * This is a fallback for environments without external cron services.
 */
export function startInProcessScheduler(baseUrl: string, cronSecret: string): void {
  if (inProcessTimer) return

  inProcessTimer = setInterval(async () => {
    const now = new Date()
    const allSchedules = getAllSchedules()

    for (const schedule of allSchedules) {
      if (!schedule.enabled || !schedule.next_run) continue

      const nextRun = new Date(schedule.next_run)
      if (now >= nextRun) {
        const startTime = Date.now()
        try {
          const res = await fetch(`${baseUrl}/api/cron/email-summary`, {
            method: 'GET',
            headers: { Authorization: `Bearer ${cronSecret}` },
          })
          const data = await res.json()
          const duration = Date.now() - startTime

          recordExecution(
            schedule.id,
            data.success ? 'success' : 'error',
            data.success ? 'Scheduled execution completed' : (data.error || 'Unknown error'),
            duration
          )
        } catch (err) {
          const duration = Date.now() - startTime
          recordExecution(
            schedule.id,
            'error',
            err instanceof Error ? err.message : 'Scheduled execution failed',
            duration
          )
        }
      }
    }
  }, 60_000) // Check every minute
}

export function stopInProcessScheduler(): void {
  if (inProcessTimer) {
    clearInterval(inProcessTimer)
    inProcessTimer = null
  }
}
