/** A mistake in how a suite uses Given.js: the run fails and no report is written. */
export class GivenError extends Error {
  override name = 'GivenError';
}
