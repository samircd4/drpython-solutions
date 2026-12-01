'use client';

import { motion, useReducedMotion } from 'framer-motion';

/**
 * Scroll-triggered fade-up. Runs once and never tracks the pointer.
 *
 * Always renders the same motion element on server and client so hydration
 * matches (swapping to a plain tag under reduced motion left the server's
 * inline `opacity:0` in place). With reduced motion the reveal is instant
 * and has no movement.
 */
export default function Reveal({ children, delay = 0, className, as = 'div' }) {
    const reduce = useReducedMotion();
    const MotionTag = motion[as] ?? motion.div;

    return (
        <MotionTag
            className={className}
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-60px' }}
            transition={reduce ? { duration: 0 } : { duration: 0.5, delay, ease: 'easeOut' }}
        >
            {children}
        </MotionTag>
    );
}
