import { describe, expect, it } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { useDisclosure } from '../use-disclosure'

describe('useDisclosure', () => {
  it('starts closed by default', () => {
    const { result } = renderHook(() => useDisclosure())
    expect(result.current.isOpen).toBe(false)
  })

  it('honours an initial open state', () => {
    const { result } = renderHook(() => useDisclosure(true))
    expect(result.current.isOpen).toBe(true)
  })

  it('open/close/toggle/setOpen drive isOpen', () => {
    const { result } = renderHook(() => useDisclosure())

    act(() => result.current.open())
    expect(result.current.isOpen).toBe(true)

    act(() => result.current.close())
    expect(result.current.isOpen).toBe(false)

    act(() => result.current.toggle())
    expect(result.current.isOpen).toBe(true)

    act(() => result.current.setOpen(false))
    expect(result.current.isOpen).toBe(false)
  })

  it('toggle flips the current value', () => {
    const { result } = renderHook(() => useDisclosure(false))
    act(() => result.current.toggle())
    expect(result.current.isOpen).toBe(true)
    act(() => result.current.toggle())
    expect(result.current.isOpen).toBe(false)
  })
})
