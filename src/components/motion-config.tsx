"use client";

import type { ReactNode } from "react";
import { MotionConfig } from "framer-motion";

/** Turns off movement for visitors who ask their device for less motion. */
export function ReducedMotion({ children }: { children: ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
