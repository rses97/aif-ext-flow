// The packages come from the npm registry, so this test needs a connection or the npm cache.
import { testReleases } from './support/release.mjs';

testReleases('packages');
