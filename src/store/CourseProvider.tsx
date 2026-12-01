import type { ReactNode } from 'react'
import { supabase } from '../lib/supabase'
import { DemoCourseProvider } from './DemoCourseProvider'
import { SupabaseCourseProvider } from './SupabaseCourseProvider'

/** Scopes the store to one class: Supabase when configured, in-memory demo data otherwise. */
export function CourseProvider({ courseId, children }: { courseId: string; children: ReactNode }) {
  return supabase ? (
    <SupabaseCourseProvider courseId={courseId}>{children}</SupabaseCourseProvider>
  ) : (
    <DemoCourseProvider courseId={courseId}>{children}</DemoCourseProvider>
  )
}
