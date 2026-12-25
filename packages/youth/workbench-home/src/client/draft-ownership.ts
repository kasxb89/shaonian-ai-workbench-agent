/** Tracks the composer draft text the workbench wrote for the active direction of each Session. */

/**
 * Ownership record for workbench-written drafts. A new direction replaces an
 * empty draft or text the workbench still owns byte for byte; text the student
 * edited is kept and receives appended prompts instead.
 */
export class OwnedDrafts {
  private readonly bySession = new Map<string, string>()

  /**
   * Whether a new prompt can replace the existing draft instead of appending.
   * @param sessionId - Session whose composer is being prepared.
   * @param draft - current draft text.
   * @returns true when the draft is empty or equals the recorded workbench text.
   */
  replaces(sessionId: string, draft: string): boolean {
    return draft === '' || this.bySession.get(sessionId) === draft
  }

  /**
   * Record a draft the workbench created or replaced as a whole.
   * @param sessionId - Session whose composer was prepared.
   * @param draft - draft text written by the workbench.
   */
  replaced(sessionId: string, draft: string): void {
    this.bySession.set(sessionId, draft)
  }

  /**
   * Record an appended prompt while the draft stayed wholly workbench-owned.
   * @param sessionId - Session whose composer received the appended prompt.
   * @param before - draft text before the append.
   * @param after - draft text after the append.
   */
  appended(sessionId: string, before: string, after: string): void {
    if (before === '' || this.bySession.get(sessionId) === before) this.bySession.set(sessionId, after)
  }

  /**
   * Whether the draft still equals the text the workbench recorded.
   * @param sessionId - Session to check.
   * @param draft - current draft text.
   * @returns true when the whole draft is unchanged workbench text.
   */
  owns(sessionId: string, draft: string): boolean {
    return this.bySession.get(sessionId) === draft
  }

  /**
   * Stop tracking one Session's draft.
   * @param sessionId - Session to forget.
   */
  forget(sessionId: string): void {
    this.bySession.delete(sessionId)
  }
}
