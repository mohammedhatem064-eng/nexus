import test from 'node:test';
import assert from 'node:assert/strict';
import * as superplatform from '../web/superplatform.js';

test('NEXUS web expansion exports the Developer Studio and App Builder', () => {
  assert.equal(typeof superplatform.renderDeveloperStudio, 'function');
  assert.equal(typeof superplatform.renderAppBuilder, 'function');
});
