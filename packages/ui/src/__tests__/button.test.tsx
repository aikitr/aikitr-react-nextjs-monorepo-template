import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { Button } from '../primitives/button'

describe('Button', () => {
  it('renders a native button by default', () => {
    render(<Button>Save</Button>)
    const button = screen.getByRole('button', { name: 'Save' })
    expect(button.tagName).toBe('BUTTON')
    expect(button.hasAttribute('disabled')).toBe(false)
  })

  it('disables itself and exposes aria-busy while loading', () => {
    render(<Button loading>Save</Button>)
    const button = screen.getByRole('button', { name: /save/i })
    expect((button as HTMLButtonElement).disabled).toBe(true)
    expect(button.getAttribute('aria-busy')).toBe('true')
  })

  it('does not fire onClick while loading', async () => {
    const onClick = vi.fn()
    render(
      <Button loading onClick={onClick}>
        Save
      </Button>,
    )
    screen.getByRole('button', { name: /save/i }).click()
    expect(onClick).not.toHaveBeenCalled()
  })

  it('renders the child element when asChild is set', () => {
    render(
      <Button asChild>
        <a href="/settings">Settings</a>
      </Button>,
    )
    const link = screen.getByRole('link', { name: 'Settings' })
    expect(link.tagName).toBe('A')
    // `disabled` is invalid on <a>; the state must be expressed via ARIA only.
    expect(link.hasAttribute('disabled')).toBe(false)
  })

  it('uses aria-disabled instead of disabled when rendering through Slot', () => {
    render(
      <Button asChild disabled>
        <a href="/settings">Settings</a>
      </Button>,
    )
    const link = screen.getByRole('link', { name: 'Settings' })
    expect(link.getAttribute('aria-disabled')).toBe('true')
    expect(link.hasAttribute('disabled')).toBe(false)
  })

  it('applies variant and size classes from cva', () => {
    render(
      <Button variant="destructive" size="lg">
        Delete
      </Button>,
    )
    const className = screen.getByRole('button', { name: 'Delete' }).className
    expect(className).toContain('bg-destructive')
    expect(className).toContain('h-10')
  })

  it('lets a caller override conflicting utilities via cn/tailwind-merge', () => {
    render(<Button className="h-20">Tall</Button>)
    const className = screen.getByRole('button', { name: 'Tall' }).className
    expect(className).toContain('h-20')
    expect(className).not.toContain('h-9')
  })
})
