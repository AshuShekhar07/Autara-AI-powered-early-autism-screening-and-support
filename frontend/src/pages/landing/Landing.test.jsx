import React from 'react'
import { describe, it, expect, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Routes, Route } from 'react-router-dom'

const auth = vi.hoisted(() => ({ user: null, role: null, verified: false, loading: false }))
vi.mock('../../context/AuthContext', () => ({ useAuth: () => auth }))
const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }))
vi.mock('../../lib/api', () => ({ api, default: api }))

import Landing from './Landing'
import { PrivacyNotice, TermsOfUse, MedicalDisclaimer } from '../legal/LegalPages'
import SignupForm from '../auth/SignupForm'

const at = (ui, path = '/') => render(<MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter>)

describe('Landing page', () => {
  it('has the hero, the three chapters, how it works, principles and the closing call to action', () => {
    at(<Landing />)
    expect(screen.getByRole('heading', { level: 1, name: /Early signs, noticed early/ })).toBeInTheDocument()
    for (const name of [/Every child develops/, /The earlier you notice/, /How it works/, /Built to be trusted/, /Help Autara help you understand your child, early/]) {
      expect(screen.getByRole('heading', { name })).toBeInTheDocument()
    }
  })

  it('offers log in / sign up in the header and again at the end', () => {
    at(<Landing />)
    const header = screen.getByRole('banner')
    expect(within(header).getByRole('link', { name: 'Log in' })).toHaveAttribute('href', '/login')
    expect(within(header).getByRole('link', { name: 'Get started' })).toHaveAttribute('href', '/signup')
    const finale = screen.getByRole('region', { name: /Help Autara help you understand your child, early/ })
    expect(within(finale).getByRole('link', { name: 'Create an account' })).toHaveAttribute('href', '/signup')
    expect(within(finale).getByRole('link', { name: 'Log in' })).toHaveAttribute('href', '/login')
  })

  it('a signed-in user sees "Open dashboard" instead', () => {
    Object.assign(auth, { user: { uid: 'u' }, role: 'caregiver', verified: true })
    at(<Landing />)
    expect(screen.getByRole('link', { name: 'Open dashboard' })).toHaveAttribute('href', '/dashboard')
    Object.assign(auth, { user: null, role: null })
  })

  it('never says "cure", always carries the disclaimer, consent statement and links to the legal pages and sources', () => {
    const { container } = at(<Landing />)
    expect(container.textContent).not.toMatch(/\bcure/i)
    expect(container.textContent).toMatch(/does not diagnose/)
    expect(container.textContent).toMatch(/Digital Personal Data Protection Act, 2023/)
    expect(container.textContent).toMatch(/call 112/)
    for (const name of ['Privacy notice', 'Terms of use', 'Medical disclaimer']) {
      expect(screen.getAllByRole('link', { name })[0]).toHaveAttribute('href', `/${{ 'Privacy notice': 'privacy', 'Terms of use': 'terms', 'Medical disclaimer': 'disclaimer' }[name]}`)
    }
    expect(screen.getAllByRole('link', { name: /Source: CDC/ })[0].getAttribute('href')).toMatch(/^https:\/\/www\.cdc\.gov\//)
  })

  it('every image has a text alternative or is marked decorative', () => {
    const { container } = at(<Landing />)
    for (const img of container.querySelectorAll('img')) expect(img.hasAttribute('alt')).toBe(true)
  })
})

describe('Legal pages', () => {
  it.each([
    ['Privacy notice', PrivacyNotice, /parent or legal guardian/],
    ['Terms of use', TermsOfUse, /18 or older/],
    ['Medical disclaimer', MedicalDisclaimer, /cannot confirm or rule out autism/],
  ])('%s renders its key content', (title, Page, text) => {
    const { container } = at(<Page />)
    expect(screen.getByRole('heading', { level: 1, name: title })).toBeInTheDocument()
    expect(container.textContent).toMatch(text)
    expect(container.textContent).not.toMatch(/\bcure[sd]?\b(?! anything)/i)
  })
})

describe('Sign-up consent', () => {
  it('a parent must tick both the guardian-consent and the terms boxes, and the consent is sent to the server', async () => {
    const signupFn = vi.fn(async () => ({ user: {} }))
    Object.assign(auth, { signup: signupFn, hydrateProfile: vi.fn(async () => ({ role: 'caregiver', verified: true })), resendVerification: vi.fn(async () => {}) })
    api.post.mockResolvedValue({ uid: 'x', role: 'caregiver', verified: true })
    at(<Routes><Route path="/signup" element={<SignupForm />} /></Routes>, '/signup')
    const user = userEvent.setup()
    await user.type(screen.getByLabelText('Full name'), 'Test Parent')
    await user.type(screen.getByLabelText('Email address'), 'p@example.test')
    await user.type(screen.getByLabelText('Password', { exact: true }), 'Sup3r-secret!')
    await user.type(screen.getByLabelText('Confirm password'), 'Sup3r-secret!')
    await user.type(screen.getByLabelText("Child's name"), 'Mira')
    await user.type(screen.getByLabelText("Child's date of birth"), '2024-12-01')
    await user.click(screen.getByRole('button', { name: 'Create account' }))
    expect(await screen.findByText(/parent or legal guardian and give consent/)).toBeInTheDocument()
    expect(screen.getByText(/Please accept the Terms of use/)).toBeInTheDocument()
    expect(signupFn).not.toHaveBeenCalled()

    await user.click(screen.getByRole('checkbox', { name: /parent or legal guardian/ }))
    await user.click(screen.getByRole('checkbox', { name: /I agree to the Terms of use/ }))
    await user.click(screen.getByRole('button', { name: 'Create account' }))
    expect(signupFn).toHaveBeenCalled()
    expect(api.post).toHaveBeenCalledWith('/api/auth/signup', expect.objectContaining({ consent: { terms: true, guardian: true } }))
  })
})
