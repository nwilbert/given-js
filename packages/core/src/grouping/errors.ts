import { GivenError } from '../errors.ts';

/** An authoring form a grouped scenario would misreport: the run fails and no report is written. */
export class GroupingError extends GivenError {
  override name = 'GroupingError';
}
