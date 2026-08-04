'use client'

import {
  AnimatePresence,
  motion,
  useReducedMotion,
  type HTMLMotionProps,
  type Transition as MotionTransition,
} from 'motion/react'
import * as React from 'react'

import { cn } from '../lib/cn'

/**
 * Motion helpers with a hard rule: every animation respects
 * `prefers-reduced-motion`. When reduced motion is requested we jump straight
 * to the final state instead of playing a shortened animation.
 *
 * Props extend `HTMLMotionProps<'div'>` rather than the DOM prop types —
 * `onAnimationStart`, `onDrag` and friends have incompatible signatures
 * between React and Motion, and mixing them is a classic source of red squiggles.
 */

const EASE_OUT: MotionTransition = { duration: 0.24, ease: [0.16, 1, 0.3, 1] }

export interface FadeInProps extends HTMLMotionProps<'div'> {
  delay?: number
  /** Slide distance in px along the Y axis. Use 0 for a pure fade. */
  offset?: number
}

export function FadeIn({ children, className, delay = 0, offset = 8, ...props }: FadeInProps) {
  const reduced = useReducedMotion()
  return (
    <motion.div
      initial={reduced ? false : { opacity: 0, y: offset }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ ...EASE_OUT, delay: reduced ? 0 : delay }}
      className={cn(className)}
      {...props}
    >
      {children}
    </motion.div>
  )
}

export interface StaggerProps extends HTMLMotionProps<'div'> {
  /** Seconds between children. */
  gap?: number
}

export function Stagger({ children, className, gap = 0.05, ...props }: StaggerProps) {
  const reduced = useReducedMotion()
  return (
    <motion.div
      initial="hidden"
      animate="visible"
      variants={{
        hidden: {},
        visible: { transition: { staggerChildren: reduced ? 0 : gap } },
      }}
      className={cn(className)}
      {...props}
    >
      {children}
    </motion.div>
  )
}

export function StaggerItem({ children, className, ...props }: HTMLMotionProps<'div'>) {
  const reduced = useReducedMotion()
  return (
    <motion.div
      variants={{
        hidden: reduced ? { opacity: 1 } : { opacity: 0, y: 8 },
        visible: { opacity: 1, y: 0 },
      }}
      transition={EASE_OUT}
      className={cn(className)}
      {...props}
    >
      {children}
    </motion.div>
  )
}

export interface CrossFadeProps {
  /** Changing this key triggers the exit/enter cycle. */
  transitionKey: React.Key
  children: React.ReactNode
  className?: string
}

/**
 * Cross-fades between keyed children — useful for swapping loading/loaded
 * views without a layout jump.
 */
export function CrossFade({ transitionKey, children, className }: CrossFadeProps) {
  const reduced = useReducedMotion()
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={transitionKey}
        initial={reduced ? false : { opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={reduced ? { opacity: 1 } : { opacity: 0 }}
        transition={{ duration: 0.15 }}
        className={cn(className)}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  )
}
