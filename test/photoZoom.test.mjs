import test from 'node:test';
import assert from 'node:assert/strict';
import { initialZoom, touchFrame, zoomFrom } from '../src/utils/photoZoom.js';

const frame = { width: 320, height: 640 };
const landscape = { width: 1600, height: 800 };
const pinch = (x, distance) => touchFrame([
  { locationX: x-distance/2, locationY: 320 },
  { locationX: x+distance/2, locationY: 320 },
], frame);

test('pinch anchors the selected photo point and respects letterboxing', () => {
  const zoom = zoomFrom(pinch(200,50), pinch(200,100), initialZoom, frame, landscape);
  assert.deepEqual(zoom, { scale:2, x:-40, y:0 });
  assert.deepEqual(zoomFrom(pinch(200,100), pinch(200,50), zoom, frame, landscape), initialZoom);
});

test('one finger pans within bounds and double tap resets', () => {
  const from = pinch(160,0);
  const to = { ...from, x:500, y:-400 };
  const zoom = zoomFrom(from,from,initialZoom,frame,landscape,2.5);
  const pan = zoomFrom(from,to,zoom,frame,landscape);
  assert.deepEqual(pan, { scale:2.5, x:240, y:0 });
  assert.deepEqual(zoomFrom(to,to,pan,frame,landscape,1), initialZoom);
});

test('pinch scale remains between original and six times on portrait photos', () => {
  const portrait = { width:300, height:900 };
  const zoom = zoomFrom(pinch(160,10),pinch(160,280),initialZoom,frame,portrait);
  assert.equal(zoom.scale,6);
  assert.deepEqual(zoomFrom(pinch(160,280),pinch(160,10),zoom,frame,portrait),initialZoom);
});
