import { Initial1797850920000 } from './1797850920000-Initial.js';
import { DropApiKeys1797850980000 } from './1797850980000-DropApiKeys.js';
import { AddTournamentGender1797977030187 } from './1797977030187-AddTournamentGender.js';
import { AddFixtureCorrections1798209091866 } from './1798209091866-AddFixtureCorrections.js';
import { AddImages1798288949174 } from './1798288949174-AddImages.js';

/** every migration of competition-service: a new one is added at the end */
export const MIGRATIONS = [
  Initial1797850920000,
  DropApiKeys1797850980000,
  AddTournamentGender1797977030187,
  AddFixtureCorrections1798209091866,
  AddImages1798288949174,
];
