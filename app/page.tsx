'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { callAIAgent } from '@/lib/aiAgent'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import {
  HiOutlineMail,
  HiOutlineClock,
  HiOutlineCog,
  HiOutlinePlay,
  HiOutlineCheckCircle,
  HiOutlineExclamationCircle,
  HiOutlineChevronDown,
  HiOutlineChevronUp,
  HiOutlineRefresh,
  HiOutlineCalendar,
  HiOutlineInbox,
  HiOutlineX,
  HiOutlineBell,
} from 'react-icons/hi'

// --------------- Types ---------------

interface EmailItem {
  sender: string
  subject: string
  brief_summary: string
  priority: 'High' | 'Medium' | 'Low'
  action_needed: string | null
}

interface SummaryData {
  total_emails_fetched: number
  high_priority_count: number
  medium_priority_count: number
  low_priority_count: number
  summary_sent: boolean
  summary_subject: string
}

interface SummaryEntry {
  id: string
  date: string
  summary: string
  data: SummaryData
  items: EmailItem[]
  timestamp: string
}

interface Preferences {
  includeActionItems: boolean
  highlightSenders: boolean
  subjectOnly: boolean
}

// --------------- Constants ---------------

const AGENT_ID = '698a5b7cafc4ab6819a41108'
const AGENT_MESSAGE = 'Fetch my last 10 emails and generate a daily summary'
const STORAGE_KEY = 'email_summary_history'
const PREFS_KEY = 'email_summary_preferences'

// --------------- Sample Data ---------------

const SAMPLE_ENTRIES: SummaryEntry[] = [
  {
    id: 'sample-1',
    date: 'Today',
    summary: 'Your inbox had 10 emails this morning. Two require urgent attention: a project deadline extension and a security credential update. Four medium-priority items include benefits enrollment, weekly digest, a lunch meeting follow-up, and standup notes. The remaining four are low-priority notifications from Amazon, Medium, Spotify, and marketing.',
    data: {
      total_emails_fetched: 10,
      high_priority_count: 2,
      medium_priority_count: 4,
      low_priority_count: 4,
      summary_sent: true,
      summary_subject: 'Daily Email Summary - Today',
    },
    items: [
      { sender: 'Jane Smith', subject: 'Urgent: Project Deadline Extended', brief_summary: "Project HORIZON's deadline has been extended by one week; key deliverables updated.", priority: 'High', action_needed: 'Review new timeline and confirm availability.' },
      { sender: 'Paul Johnson', subject: 'Action Needed: Update Security Credentials', brief_summary: 'Please update your corporate credentials by end of the day to maintain access.', priority: 'High', action_needed: 'Reset password through the provided portal link.' },
      { sender: 'HR Department', subject: 'Benefits Enrollment Reminder', brief_summary: 'Open enrollment for health benefits closes soon.', priority: 'Medium', action_needed: 'Optional: Review current selections if changes are desired.' },
      { sender: 'Weekly Digest', subject: 'Your Company Weekly Summary', brief_summary: 'Highlights of the week, team news, and upcoming milestones.', priority: 'Medium', action_needed: null },
      { sender: 'Emily Chen', subject: 'Lunch Meeting Follow-Up', brief_summary: 'Thanks for meeting; attached are the discussed documents.', priority: 'Medium', action_needed: 'See attached files for review.' },
      { sender: 'Mark Reyes', subject: 'Team Standup: Notes & Next Steps', brief_summary: 'Summary of today\'s standup and assigned action items.', priority: 'Medium', action_needed: 'Check notes for your assigned tasks.' },
      { sender: 'Amazon', subject: 'Your Order Has Shipped', brief_summary: 'Your recent order is on its way with tracking information provided.', priority: 'Low', action_needed: null },
      { sender: 'Medium Daily', subject: 'Top Stories For You', brief_summary: "Today's recommended reading and trending articles.", priority: 'Low', action_needed: null },
      { sender: 'Spotify', subject: 'Discover Weekly: New Music Picks', brief_summary: 'Personalized playlist updates for your listening enjoyment.', priority: 'Low', action_needed: null },
      { sender: 'Marketing News', subject: 'Limited Time Offer Just For You', brief_summary: 'Exclusive promotions and deals available this week.', priority: 'Low', action_needed: null },
    ],
    timestamp: '2024-06-09T04:00:00Z',
  },
  {
    id: 'sample-2',
    date: 'Yesterday',
    summary: 'Yesterday you received 10 emails. One high-priority item about a client contract review, three medium-priority internal updates, and six low-priority newsletters and notifications.',
    data: {
      total_emails_fetched: 10,
      high_priority_count: 1,
      medium_priority_count: 3,
      low_priority_count: 6,
      summary_sent: true,
      summary_subject: 'Daily Email Summary - Yesterday',
    },
    items: [
      { sender: 'Legal Team', subject: 'Contract Review Required', brief_summary: 'New client contract needs your review and signature by Friday.', priority: 'High', action_needed: 'Review contract and provide feedback.' },
      { sender: 'DevOps', subject: 'Server Maintenance Window', brief_summary: 'Scheduled maintenance this weekend from 2-6 AM.', priority: 'Medium', action_needed: null },
      { sender: 'Sarah Kim', subject: 'Q3 Report Draft', brief_summary: 'Draft quarterly report is ready for your input.', priority: 'Medium', action_needed: 'Add your section by Thursday.' },
      { sender: 'IT Support', subject: 'Software Update Available', brief_summary: 'New version of design tools available for download.', priority: 'Medium', action_needed: 'Update at your convenience.' },
    ],
    timestamp: '2024-06-08T04:00:00Z',
  },
  {
    id: 'sample-3',
    date: '2 days ago',
    summary: 'A quieter day with 10 emails. No high-priority items. Five medium-priority team communications and five low-priority automated notifications.',
    data: {
      total_emails_fetched: 10,
      high_priority_count: 0,
      medium_priority_count: 5,
      low_priority_count: 5,
      summary_sent: true,
      summary_subject: 'Daily Email Summary - 2 days ago',
    },
    items: [
      { sender: 'Team Lead', subject: 'Sprint Planning Notes', brief_summary: 'Notes from sprint planning meeting with assigned stories.', priority: 'Medium', action_needed: 'Review your assigned stories.' },
      { sender: 'Finance', subject: 'Expense Report Reminder', brief_summary: 'Submit expense reports for the month by end of week.', priority: 'Medium', action_needed: 'Submit expense report.' },
    ],
    timestamp: '2024-06-07T04:00:00Z',
  },
]

// --------------- Helper Components ---------------

function PriorityBadge({ priority }: { priority: string }) {
  if (priority === 'High') {
    return <Badge className="bg-red-500/20 text-red-400 border-red-500/30 hover:bg-red-500/30">High</Badge>
  }
  if (priority === 'Medium') {
    return <Badge className="bg-amber-500/20 text-amber-400 border-amber-500/30 hover:bg-amber-500/30">Medium</Badge>
  }
  return <Badge className="bg-muted text-muted-foreground border-border hover:bg-muted">Low</Badge>
}

function StatusMessage({ message, type }: { message: string; type: 'success' | 'error' }) {
  return (
    <div className={`flex items-center gap-2 px-4 py-3 rounded-lg text-sm font-medium ${type === 'success' ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/25' : 'bg-red-500/15 text-red-400 border border-red-500/25'}`}>
      {type === 'success' ? <HiOutlineCheckCircle className="w-5 h-5 flex-shrink-0" /> : <HiOutlineExclamationCircle className="w-5 h-5 flex-shrink-0" />}
      <span>{message}</span>
    </div>
  )
}

function StatusCard({ icon, label, value, accent }: { icon: React.ReactNode; label: string; value: string; accent?: boolean }) {
  return (
    <div className="glass-card rounded-lg p-5 flex flex-col gap-2">
      <div className="flex items-center gap-2 text-muted-foreground text-xs font-medium uppercase tracking-wider">
        {icon}
        <span>{label}</span>
      </div>
      <p className={`text-lg font-semibold tracking-tight ${accent ? 'text-emerald-400' : 'text-foreground'}`}>
        {value}
      </p>
    </div>
  )
}

function EmailItemCard({ item, highlightSenders, subjectOnly }: { item: EmailItem; highlightSenders: boolean; subjectOnly: boolean }) {
  const senderName = item?.sender ?? 'Unknown'
  const subject = item?.subject ?? 'No subject'
  const briefSummary = item?.brief_summary ?? ''
  const priority = item?.priority ?? 'Low'
  const actionNeeded = item?.action_needed

  return (
    <div className="glass-card rounded-lg p-4 transition-all duration-200 hover:border-white/15">
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1.5">
            <PriorityBadge priority={priority} />
            <span className={`text-sm font-medium truncate ${highlightSenders && priority === 'High' ? 'text-primary' : 'text-muted-foreground'}`}>
              {senderName}
            </span>
          </div>
          <h4 className="text-sm font-semibold text-foreground truncate tracking-tight">{subject}</h4>
          {!subjectOnly && (
            <p className="text-xs text-muted-foreground mt-1.5 line-clamp-2 leading-relaxed">{briefSummary}</p>
          )}
          {actionNeeded && (
            <div className="flex items-start gap-1.5 mt-2 text-xs text-amber-400/90">
              <HiOutlineExclamationCircle className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
              <span>{actionNeeded}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function SummaryCard({
  entry,
  isExpanded,
  onToggle,
  preferences,
}: {
  entry: SummaryEntry
  isExpanded: boolean
  onToggle: () => void
  preferences: Preferences
}) {
  const data = entry?.data
  const items = Array.isArray(entry?.items) ? entry.items : []
  const totalEmails = data?.total_emails_fetched ?? 0
  const highCount = data?.high_priority_count ?? 0
  const mediumCount = data?.medium_priority_count ?? 0
  const lowCount = data?.low_priority_count ?? 0
  const summaryText = entry?.summary ?? ''
  const date = entry?.date ?? ''
  const sentStatus = data?.summary_sent

  return (
    <div className="glass-card rounded-lg overflow-hidden transition-all duration-300">
      <button onClick={onToggle} className="w-full text-left p-5 hover:bg-white/[0.03] transition-colors duration-200">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-primary/15 flex items-center justify-center flex-shrink-0">
              <HiOutlineCalendar className="w-4.5 h-4.5 text-primary" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-foreground tracking-tight">{date}</h3>
              <p className="text-xs text-muted-foreground mt-0.5">{totalEmails} emails processed</p>
            </div>
          </div>
          <div className="flex items-center gap-3 flex-shrink-0">
            <div className="hidden sm:flex items-center gap-2">
              {highCount > 0 && (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-red-400 bg-red-500/10 px-2 py-0.5 rounded-full">{highCount} high</span>
              )}
              {mediumCount > 0 && (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded-full">{mediumCount} med</span>
              )}
              {lowCount > 0 && (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground bg-muted/50 px-2 py-0.5 rounded-full">{lowCount} low</span>
              )}
            </div>
            {sentStatus && (
              <HiOutlineCheckCircle className="w-4 h-4 text-emerald-400 flex-shrink-0" />
            )}
            {isExpanded ? (
              <HiOutlineChevronUp className="w-4 h-4 text-muted-foreground" />
            ) : (
              <HiOutlineChevronDown className="w-4 h-4 text-muted-foreground" />
            )}
          </div>
        </div>
      </button>

      {isExpanded && (
        <div className="border-t border-white/[0.06]">
          <div className="p-5 space-y-4">
            {/* Summary text */}
            <div>
              <h4 className="text-xs font-medium uppercase tracking-wider text-muted-foreground mb-2">Summary</h4>
              <p className="text-sm text-foreground/85 leading-relaxed">{summaryText}</p>
            </div>

            {/* Priority breakdown */}
            <div className="flex items-center gap-4 sm:hidden">
              {highCount > 0 && (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-red-400">{highCount} high priority</span>
              )}
              {mediumCount > 0 && (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-400">{mediumCount} medium</span>
              )}
              {lowCount > 0 && (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground">{lowCount} low</span>
              )}
            </div>

            <Separator className="bg-white/[0.06]" />

            {/* Email items */}
            <div>
              <h4 className="text-xs font-medium uppercase tracking-wider text-muted-foreground mb-3">
                Emails ({items.length})
              </h4>
              <div className="grid gap-2.5">
                {items.map((item, idx) => (
                  <EmailItemCard
                    key={idx}
                    item={item}
                    highlightSenders={preferences.highlightSenders}
                    subjectOnly={preferences.subjectOnly}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function AgentInfoCard({ loading }: { loading: boolean }) {
  return (
    <div className="glass-card rounded-lg p-4">
      <div className="flex items-center gap-3">
        <div className={`w-2 h-2 rounded-full flex-shrink-0 ${loading ? 'bg-amber-400 animate-pulse' : 'bg-emerald-400'}`} />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-foreground tracking-tight">Email Summary Agent</p>
          <p className="text-xs text-muted-foreground mt-0.5">Fetches, analyzes, and summarizes your inbox</p>
        </div>
        <span className="text-[10px] font-mono text-muted-foreground/60 flex-shrink-0">698a5b...1108</span>
      </div>
    </div>
  )
}

// --------------- Main Page ---------------

export default function Home() {
  const [summaryHistory, setSummaryHistory] = useState<SummaryEntry[]>([])
  const [loading, setLoading] = useState(false)
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [showSampleData, setShowSampleData] = useState(false)
  const [preferences, setPreferences] = useState<Preferences>({
    includeActionItems: true,
    highlightSenders: true,
    subjectOnly: false,
  })
  const [statusMessage, setStatusMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null)
  const [lastRunTime, setLastRunTime] = useState<string>('')
  const [mounted, setMounted] = useState(false)

  // Scheduled run state
  const [scheduledRunTarget, setScheduledRunTarget] = useState<number | null>(null)
  const [countdown, setCountdown] = useState<string>('')
  const scheduledTimerRef = useRef<NodeJS.Timeout | null>(null)
  const countdownIntervalRef = useRef<NodeJS.Timeout | null>(null)
  const handleRunNowRef = useRef<(() => Promise<void>) | null>(null)

  // Load from localStorage on mount
  useEffect(() => {
    setMounted(true)
    try {
      const saved = localStorage.getItem(STORAGE_KEY)
      if (saved) {
        const parsed = JSON.parse(saved)
        if (Array.isArray(parsed)) {
          setSummaryHistory(parsed)
        }
      }
      const savedPrefs = localStorage.getItem(PREFS_KEY)
      if (savedPrefs) {
        const parsedPrefs = JSON.parse(savedPrefs)
        setPreferences((prev) => ({ ...prev, ...parsedPrefs }))
      }
      const savedLastRun = localStorage.getItem('email_summary_last_run')
      if (savedLastRun) {
        setLastRunTime(savedLastRun)
      }
    } catch {
      // ignore parse errors
    }
  }, [])

  // Save history to localStorage
  useEffect(() => {
    if (mounted && summaryHistory.length > 0) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(summaryHistory))
      } catch {
        // ignore
      }
    }
  }, [summaryHistory, mounted])

  // Save preferences to localStorage
  useEffect(() => {
    if (mounted) {
      try {
        localStorage.setItem(PREFS_KEY, JSON.stringify(preferences))
      } catch {
        // ignore
      }
    }
  }, [preferences, mounted])

  // Auto-dismiss status message
  useEffect(() => {
    if (statusMessage) {
      const timer = setTimeout(() => setStatusMessage(null), 5000)
      return () => clearTimeout(timer)
    }
  }, [statusMessage])

  // Countdown ticker for scheduled runs
  useEffect(() => {
    if (scheduledRunTarget === null) {
      setCountdown('')
      if (countdownIntervalRef.current) {
        clearInterval(countdownIntervalRef.current)
        countdownIntervalRef.current = null
      }
      return
    }

    const tick = () => {
      const remaining = scheduledRunTarget - Date.now()
      if (remaining <= 0) {
        setCountdown('0:00')
        return
      }
      const totalSeconds = Math.ceil(remaining / 1000)
      const mins = Math.floor(totalSeconds / 60)
      const secs = totalSeconds % 60
      setCountdown(`${mins}:${secs.toString().padStart(2, '0')}`)
    }

    tick()
    countdownIntervalRef.current = setInterval(tick, 1000)

    return () => {
      if (countdownIntervalRef.current) {
        clearInterval(countdownIntervalRef.current)
        countdownIntervalRef.current = null
      }
    }
  }, [scheduledRunTarget])

  // Schedule a run for N minutes from now
  const handleScheduleRun = useCallback((minutes: number) => {
    // Clear any existing schedule
    if (scheduledTimerRef.current) {
      clearTimeout(scheduledTimerRef.current)
    }

    const targetTime = Date.now() + minutes * 60 * 1000
    setScheduledRunTarget(targetTime)

    const targetDate = new Date(targetTime)
    const timeStr = targetDate.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    setStatusMessage({ text: `Run scheduled for ${timeStr} (in ${minutes} minute${minutes !== 1 ? 's' : ''})`, type: 'success' })

    scheduledTimerRef.current = setTimeout(() => {
      setScheduledRunTarget(null)
      scheduledTimerRef.current = null
      // Trigger the run
      if (handleRunNowRef.current) {
        handleRunNowRef.current()
      }
    }, minutes * 60 * 1000)
  }, [])

  // Cancel a scheduled run
  const handleCancelSchedule = useCallback(() => {
    if (scheduledTimerRef.current) {
      clearTimeout(scheduledTimerRef.current)
      scheduledTimerRef.current = null
    }
    setScheduledRunTarget(null)
    setStatusMessage({ text: 'Scheduled run cancelled', type: 'error' })
  }, [])

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      if (scheduledTimerRef.current) clearTimeout(scheduledTimerRef.current)
      if (countdownIntervalRef.current) clearInterval(countdownIntervalRef.current)
    }
  }, [])

  const handleRunNow = useCallback(async () => {
    setLoading(true)
    setStatusMessage(null)

    try {
      const apiResult = await callAIAgent(AGENT_MESSAGE, AGENT_ID)

      if (apiResult?.success && apiResult?.response?.status === 'success') {
        const agentResult = apiResult?.response?.result
        const summary = agentResult?.summary ?? ''
        const data = agentResult?.data ?? {}
        const items = Array.isArray(agentResult?.items) ? agentResult.items : []

        const now = new Date()
        const dateStr = now.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
        const timeStr = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })

        const newEntry: SummaryEntry = {
          id: `run-${now.getTime()}`,
          date: dateStr,
          summary,
          data: {
            total_emails_fetched: data?.total_emails_fetched ?? 0,
            high_priority_count: data?.high_priority_count ?? 0,
            medium_priority_count: data?.medium_priority_count ?? 0,
            low_priority_count: data?.low_priority_count ?? 0,
            summary_sent: data?.summary_sent ?? false,
            summary_subject: data?.summary_subject ?? '',
          },
          items,
          timestamp: now.toISOString(),
        }

        setSummaryHistory((prev) => [newEntry, ...prev])
        setExpandedId(newEntry.id)
        const runTimeStr = `${dateStr} at ${timeStr}`
        setLastRunTime(runTimeStr)
        try { localStorage.setItem('email_summary_last_run', runTimeStr) } catch {}
        setStatusMessage({ text: 'Email summary generated and sent successfully!', type: 'success' })
      } else {
        const errorMsg = apiResult?.response?.message ?? apiResult?.error ?? 'Failed to generate summary'
        setStatusMessage({ text: errorMsg, type: 'error' })
      }
    } catch (err) {
      setStatusMessage({ text: 'Network error. Please try again.', type: 'error' })
    } finally {
      setLoading(false)
    }
  }, [])

  // Keep ref in sync so scheduled timer callback can invoke handleRunNow
  useEffect(() => {
    handleRunNowRef.current = handleRunNow
  })

  const toggleExpanded = useCallback((id: string) => {
    setExpandedId((prev) => (prev === id ? null : id))
  }, [])

  const displayHistory = showSampleData ? SAMPLE_ENTRIES : summaryHistory

  return (
    <div className="min-h-screen text-foreground">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
        {/* Header */}
        <header className="flex items-center justify-between mb-8">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary/15 flex items-center justify-center">
              <HiOutlineMail className="w-5 h-5 text-primary" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">Daily Email Summary</h1>
              <p className="text-xs text-muted-foreground mt-0.5">AI-powered inbox analysis and scheduling</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {/* Sample Data Toggle */}
            <div className="flex items-center gap-2 mr-2">
              <Label htmlFor="sample-toggle" className="text-xs text-muted-foreground cursor-pointer">Sample Data</Label>
              <Switch
                id="sample-toggle"
                checked={showSampleData}
                onCheckedChange={setShowSampleData}
              />
            </div>
            <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
              <DialogTrigger asChild>
                <button className="w-9 h-9 rounded-lg bg-secondary/60 hover:bg-secondary flex items-center justify-center transition-colors duration-200">
                  <HiOutlineCog className="w-4.5 h-4.5 text-muted-foreground" />
                </button>
              </DialogTrigger>
              <DialogContent className="glass-card border-white/10 sm:max-w-md">
                <DialogHeader>
                  <DialogTitle className="text-foreground tracking-tight">Settings</DialogTitle>
                  <DialogDescription className="text-muted-foreground">
                    Configure your email summary preferences.
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-6 py-4">
                  {/* Schedule */}
                  <div>
                    <h4 className="text-xs font-medium uppercase tracking-wider text-muted-foreground mb-3">Schedule</h4>
                    <div className="glass-card rounded-lg p-4 flex items-center gap-3">
                      <HiOutlineClock className="w-5 h-5 text-primary flex-shrink-0" />
                      <div>
                        <p className="text-sm font-semibold text-foreground">4:00 AM IST</p>
                        <p className="text-xs text-muted-foreground">Daily automated run</p>
                      </div>
                    </div>
                  </div>

                  <Separator className="bg-white/[0.06]" />

                  {/* Preferences */}
                  <div>
                    <h4 className="text-xs font-medium uppercase tracking-wider text-muted-foreground mb-3">Preferences</h4>
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <Label htmlFor="action-items" className="text-sm text-foreground cursor-pointer">Include Action Items</Label>
                        <Switch
                          id="action-items"
                          checked={preferences.includeActionItems}
                          onCheckedChange={(checked) => setPreferences((p) => ({ ...p, includeActionItems: checked }))}
                        />
                      </div>
                      <div className="flex items-center justify-between">
                        <Label htmlFor="highlight-senders" className="text-sm text-foreground cursor-pointer">Highlight Important Senders</Label>
                        <Switch
                          id="highlight-senders"
                          checked={preferences.highlightSenders}
                          onCheckedChange={(checked) => setPreferences((p) => ({ ...p, highlightSenders: checked }))}
                        />
                      </div>
                      <div className="flex items-center justify-between">
                        <Label htmlFor="subject-only" className="text-sm text-foreground cursor-pointer">Subject-Only Mode</Label>
                        <Switch
                          id="subject-only"
                          checked={preferences.subjectOnly}
                          onCheckedChange={(checked) => setPreferences((p) => ({ ...p, subjectOnly: checked }))}
                        />
                      </div>
                    </div>
                  </div>
                </div>
                <DialogFooter>
                  <Button onClick={() => setSettingsOpen(false)} className="bg-primary text-primary-foreground hover:bg-primary/90 w-full sm:w-auto">
                    Done
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        </header>

        {/* Status Message */}
        {statusMessage && (
          <div className="mb-6">
            <StatusMessage message={statusMessage.text} type={statusMessage.type} />
          </div>
        )}

        {/* Status Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6">
          <StatusCard
            icon={<HiOutlineClock className="w-3.5 h-3.5" />}
            label="Next Scheduled Run"
            value={scheduledRunTarget ? `In ${countdown}` : 'Tomorrow at 4:00 AM'}
            accent={!!scheduledRunTarget}
          />
          <StatusCard
            icon={<HiOutlineCheckCircle className="w-3.5 h-3.5" />}
            label="Gmail Connection"
            value="Connected"
            accent
          />
          <StatusCard
            icon={<HiOutlineCalendar className="w-3.5 h-3.5" />}
            label="Last Successful Run"
            value={lastRunTime || 'No runs yet'}
          />
        </div>

        {/* Run Now & Schedule Buttons */}
        <div className="mb-8 space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <Button
              onClick={handleRunNow}
              disabled={loading}
              className="w-full sm:w-auto bg-primary text-primary-foreground hover:bg-primary/90 font-semibold px-6 py-2.5 rounded-lg transition-all duration-200 hover:shadow-lg hover:shadow-primary/20 disabled:opacity-60"
            >
              {loading ? (
                <span className="flex items-center gap-2">
                  <HiOutlineRefresh className="w-4 h-4 animate-spin" />
                  Fetching and summarizing...
                </span>
              ) : (
                <span className="flex items-center gap-2">
                  <HiOutlinePlay className="w-4 h-4" />
                  Run Now
                </span>
              )}
            </Button>

            {!scheduledRunTarget ? (
              <Button
                onClick={() => handleScheduleRun(2)}
                disabled={loading}
                variant="outline"
                className="w-full sm:w-auto border-white/10 bg-secondary/60 hover:bg-secondary text-foreground font-semibold px-6 py-2.5 rounded-lg transition-all duration-200 disabled:opacity-60"
              >
                <span className="flex items-center gap-2">
                  <HiOutlineBell className="w-4 h-4" />
                  Schedule in 2 min
                </span>
              </Button>
            ) : (
              <Button
                onClick={handleCancelSchedule}
                variant="outline"
                className="w-full sm:w-auto border-red-500/30 bg-red-500/10 hover:bg-red-500/20 text-red-400 font-semibold px-6 py-2.5 rounded-lg transition-all duration-200"
              >
                <span className="flex items-center gap-2">
                  <HiOutlineX className="w-4 h-4" />
                  Cancel Scheduled Run
                </span>
              </Button>
            )}
          </div>

          {/* Countdown Banner */}
          {scheduledRunTarget && (
            <div className="glass-card rounded-lg p-4 flex items-center gap-3 border-primary/20">
              <div className="w-9 h-9 rounded-lg bg-primary/15 flex items-center justify-center flex-shrink-0">
                <HiOutlineClock className="w-4.5 h-4.5 text-primary animate-pulse" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-foreground tracking-tight">Scheduled run in {countdown}</p>
                <p className="text-xs text-muted-foreground mt-0.5">The agent will automatically fetch and summarize your emails</p>
              </div>
              <span className="text-2xl font-mono font-bold text-primary tabular-nums">{countdown}</span>
            </div>
          )}
        </div>

        {/* Summary History */}
        <section>
          <div className="flex items-center gap-2 mb-4">
            <HiOutlineInbox className="w-4 h-4 text-muted-foreground" />
            <h2 className="text-sm font-semibold text-foreground tracking-tight">Summary History</h2>
            {displayHistory.length > 0 && (
              <span className="text-xs text-muted-foreground ml-1">({displayHistory.length})</span>
            )}
          </div>

          {displayHistory.length === 0 ? (
            <div className="glass-card rounded-lg p-10 text-center">
              <div className="w-14 h-14 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto mb-4">
                <HiOutlineMail className="w-7 h-7 text-primary/60" />
              </div>
              <h3 className="text-base font-semibold text-foreground tracking-tight mb-1.5">No summaries yet</h3>
              <p className="text-sm text-muted-foreground max-w-sm mx-auto leading-relaxed">
                Click &quot;Run Now&quot; to fetch your latest emails and generate an AI-powered summary, or enable Sample Data to see a preview.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {displayHistory.map((entry) => (
                <SummaryCard
                  key={entry.id}
                  entry={entry}
                  isExpanded={expandedId === entry.id}
                  onToggle={() => toggleExpanded(entry.id)}
                  preferences={preferences}
                />
              ))}
            </div>
          )}
        </section>

        {/* Agent Info */}
        <div className="mt-8">
          <AgentInfoCard loading={loading} />
        </div>
      </div>
    </div>
  )
}
