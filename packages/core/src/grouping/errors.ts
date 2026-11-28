/** An authoring form a grouped scenario would misreport: the run fails and no report is written. */
export class GroupingError extends Error {
  override name = 'GroupingError';
}
