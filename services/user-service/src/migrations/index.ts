import { Initial1797850920000 } from './1797850920000-Initial.js';
import { DropPlayerStats1797850980000 } from './1797850980000-DropPlayerStats.js';
import { AddPlayerGender1797976778818 } from './1797976778818-AddPlayerGender.js';
import { DropProcessedEvents1798128005574 } from './1798128005574-DropProcessedEvents.js';

/** every migration of user-service: a new one is added at the end */
export const MIGRATIONS = [Initial1797850920000, DropPlayerStats1797850980000, AddPlayerGender1797976778818, DropProcessedEvents1798128005574];
