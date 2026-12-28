import isEqual from 'lodash-es/isEqual';
import { censusReplay, recordFailure, type CensusWitness } from './soakTelemetry';

/** One cursor per band. Materialize a witness only on failure or at the
 * replay target. Census regenerates its documents in order without input
 * substitution, so a changed schedule or missing probe cannot count as a pass. */
export class CensusCursor {
  readonly group: string;
  ordinal = 0;
  sample = '';
  config = '';
  stage: CensusWitness['stage'] = 'P3';
  probe = 'boundary';
  tail: string | undefined;
  schedule!: { cuts: number[]; snapshots: string[] };
  frame = 0;
  readonly onPass?: () => void;
  private readonly target: ReturnType<typeof censusReplay>;

  constructor(group: string) {
    this.group = group;
    this.target = censusReplay(group);
    if (this.target) this.onPass = () => this.checkReplay(true);
  }

  private witness(): CensusWitness {
    const { group, ordinal, sample, config, stage } = this;
    return stage === 'P3'
      ? {
          group,
          ordinal,
          sample,
          config,
          stage,
          probe: this.probe,
          ...(this.tail === undefined ? {} : { tail: this.tail }),
        }
      : { group, ordinal, sample, config, stage, schedule: this.schedule, frame: this.frame };
  }

  private checkReplay(passed: boolean) {
    const t = this.target;
    if (
      !t ||
      t.ordinal !== this.ordinal ||
      t.config !== this.config ||
      t.stage !== this.stage ||
      t.sample !== this.sample
    )
      return;
    if (
      t.stage === 'P3'
        ? t.probe !== this.probe || t.tail !== this.tail
        : t.frame !== this.frame || !isEqual(t.schedule, this.schedule)
    )
      return;
    t.record(passed, this.witness());
  }

  failure(error: unknown) {
    recordFailure(this.group, String(error), this.witness());
    this.checkReplay(false);
  }
}
