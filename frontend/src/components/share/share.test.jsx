import React from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), delete: vi.fn(), downloadGet: vi.fn() }))
vi.mock('../../lib/api', () => ({ api, default: api }))
const auth = vi.hoisted(() => ({ user: { uid: 'cl1' }, role: 'clinician' }))
vi.mock('../../context/AuthContext', () => ({ useAuth: () => auth }))
vi.mock('../dashboard/NotificationBell', () => ({ default: () => null }))

import ShareReportPanel from './ShareReportPanel'
import SharedReports from '../../pages/SharedReports'

const team = [
  { uid: 'cl1', name: 'Dr. Me', role: 'clinician', orgName: 'Clinic' },        // the signed-in user: must not be offered
  { uid: 'th1', name: 'Tia Therapist', role: 'therapist', orgName: 'Demo Clinic' },
  { uid: 'cl2', name: 'Dr. Other', role: 'clinician' },
]
beforeEach(() => { vi.clearAllMocks(); URL.createObjectURL = vi.fn(() => 'blob:x'); URL.revokeObjectURL = vi.fn() })

function setupPanel(shares = []) {
  api.get.mockImplementation(async (path) => (path.endsWith('/care-team') ? { careTeam: team } : { shares }))
  return render(<MemoryRouter><ShareReportPanel screeningId="s1" childId="c1" /></MemoryRouter>)
}

describe('ShareReportPanel', () => {
  it('offers the care team except yourself, needs at least one person, and sends the choices', async () => {
    api.post.mockResolvedValue({ shares: [{ recipient: { name: 'Tia Therapist' } }] })
    setupPanel()
    const user = userEvent.setup()
    expect(await screen.findByRole('checkbox', { name: /Tia Therapist/ })).toBeInTheDocument()
    expect(screen.queryByRole('checkbox', { name: /Dr. Me/ })).toBeNull()
    const send = screen.getByRole('button', { name: /Share report/ })
    expect(send).toBeDisabled()

    await user.click(screen.getByRole('checkbox', { name: /Tia Therapist/ }))
    await user.click(screen.getByRole('checkbox', { name: /full behaviour log/ }))
    await user.click(send)
    expect(api.post).toHaveBeenCalledWith('/api/reports/share', { screeningId: 's1', recipientUids: ['th1'], includeFullLog: true })
    expect(await screen.findByText(/Report shared with Tia Therapist/)).toBeInTheDocument()
  })

  it('full log is off unless the box is ticked', async () => {
    api.post.mockResolvedValue({ shares: [{ recipient: { name: 'Dr. Other' } }] })
    setupPanel()
    const user = userEvent.setup()
    await user.click(await screen.findByRole('checkbox', { name: /Dr. Other/ }))
    await user.click(screen.getByRole('button', { name: /Share report/ }))
    expect(api.post.mock.calls[0][1].includeFullLog).toBe(false)
  })

  it('shows who has it and whether they opened it, and takes access back', async () => {
    api.delete.mockResolvedValue({ revoked: true })
    setupPanel([{ id: 'sh1', recipient: { uid: 'th1', name: 'Tia Therapist', role: 'therapist' }, includeFullLog: true, createdAt: '2026-11-01T10:00:00Z', openedAt: null, revokedAt: null }])
    const user = userEvent.setup()
    const row = (await screen.findByText(/not opened yet/)).closest('li')
    expect(within(row).getByText(/includes full behaviour log/)).toBeInTheDocument()
    await user.click(within(row).getByRole('button', { name: /Take back access from Tia Therapist/ }))
    expect(api.delete).toHaveBeenCalledWith('/api/reports/shares/sh1')
  })

  it('shows the server\'s reason when sharing is refused', async () => {
    api.post.mockRejectedValue(Object.assign(new Error('A report can be shared once a clinician has reviewed the screening.'), { code: 'SHARE_NOT_AVAILABLE' }))
    setupPanel()
    const user = userEvent.setup()
    await user.click(await screen.findByRole('checkbox', { name: /Dr. Other/ }))
    await user.click(screen.getByRole('button', { name: /Share report/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent('once a clinician has reviewed')
  })

  it('with no one else on the care team it says so and links to add someone', async () => {
    api.get.mockImplementation(async (path) => (path.endsWith('/care-team') ? { careTeam: [team[0]] } : { shares: [] }))
    render(<MemoryRouter><ShareReportPanel screeningId="s1" childId="c1" /></MemoryRouter>)
    expect(await screen.findByText(/no one to share with yet/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Add a professional to the care team/ })).toHaveAttribute('href', '/dashboard#care-team')
  })
})

describe('Shared reports inbox', () => {
  it('lists what was shared, marks new ones, and downloads the PDF', async () => {
    auth.role = 'therapist'
    api.get.mockResolvedValue({ shared: [
      { id: 'sh1', childId: 'c1', childName: 'Alexandra Demo', screeningId: 's1', sharedBy: { name: 'Priya Parent', role: 'caregiver' }, includeFullLog: true, createdAt: '2026-11-01T10:00:00Z', openedAt: null },
      { id: 'sh2', childId: 'c2', childName: 'Sky Demo', screeningId: 's2', sharedBy: { name: 'Dr. Meera', role: 'clinician' }, includeFullLog: false, createdAt: '2026-10-01T10:00:00Z', openedAt: '2026-10-02T10:00:00Z' },
    ] })
    api.downloadGet.mockResolvedValue({ blob: new Blob(['%PDF']), filename: 'autara-report-AD-2026-11-01.pdf' })
    render(<MemoryRouter><SharedReports /></MemoryRouter>)
    const user = userEvent.setup()
    const first = (await screen.findByText('Alexandra Demo')).closest('li')
    expect(within(first).getByText('New')).toBeInTheDocument()
    expect(within(first).getByText(/full log/)).toBeInTheDocument()
    expect(within(screen.getByText('Sky Demo').closest('li')).queryByText('New')).toBeNull()
    await user.click(within(first).getByRole('button', { name: 'Download PDF' }))
    await waitFor(() => expect(api.downloadGet).toHaveBeenCalledWith('/api/reports/shared/sh1/download'))
  })

  it('has a friendly empty state', async () => {
    auth.role = 'clinician'
    api.get.mockResolvedValue({ shared: [] })
    render(<MemoryRouter><SharedReports /></MemoryRouter>)
    expect(await screen.findByText('Nothing has been shared with you yet.')).toBeInTheDocument()
  })
})
