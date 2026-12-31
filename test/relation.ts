import assert from 'node:assert/strict';
import {afterEach, describe, it, mock} from 'node:test';
import type {LineString, MultiLineString} from 'geojson';
import {BadRequestError} from '../src/errors.ts';
import {
  getRelationData,
  parseRelationRequest,
  reverseGeometry,
  waysOf,
} from '../src/relation.ts';

describe('waysOf', () => {
  it('wraps a LineString so callers walk one shape', () => {
    const geometry: LineString = {
      type: 'LineString',
      coordinates: [
        [35, 31],
        [35.1, 31.1],
      ],
    };
    assert.deepEqual(waysOf(geometry), [
      [
        [35, 31],
        [35.1, 31.1],
      ],
    ]);
  });

  it('passes a MultiLineString through as its segments', () => {
    const geometry: MultiLineString = {
      type: 'MultiLineString',
      coordinates: [[[35, 31]], [[36, 32]]],
    };
    assert.deepEqual(waysOf(geometry), [[[35, 31]], [[36, 32]]]);
  });
});

describe('reverseGeometry', () => {
  it('reverses the points of a LineString', () => {
    const geometry: LineString = {
      type: 'LineString',
      coordinates: [
        [35, 31],
        [35.1, 31.1],
        [35.2, 31.2],
      ],
    };
    reverseGeometry(geometry);
    assert.deepEqual(geometry.coordinates, [
      [35.2, 31.2],
      [35.1, 31.1],
      [35, 31],
    ]);
  });

  /*
   * The regression this function exists for: a bare `coordinates.reverse()`
   * reorders the segments and leaves the points inside each running forwards,
   * so the walk jumps to the end of the route and then retraces each segment
   * in the original direction.
   */
  it('reverses both the segments and the points inside them', () => {
    const geometry: MultiLineString = {
      type: 'MultiLineString',
      coordinates: [
        [
          [35, 31],
          [35.1, 31.1],
        ],
        [
          [36, 32],
          [36.1, 32.1],
        ],
      ],
    };
    reverseGeometry(geometry);
    assert.deepEqual(geometry.coordinates, [
      [
        [36.1, 32.1],
        [36, 32],
      ],
      [
        [35.1, 31.1],
        [35, 31],
      ],
    ]);
  });

  it('walks the route back to front as one flat sequence', () => {
    const geometry: MultiLineString = {
      type: 'MultiLineString',
      coordinates: [
        [
          [0, 0],
          [1, 1],
        ],
        [
          [2, 2],
          [3, 3],
        ],
      ],
    };
    const forwards = waysOf(geometry).flat();
    reverseGeometry(geometry);
    assert.deepEqual(waysOf(geometry).flat(), [...forwards].reverse());
  });

  it('restores the original order when applied twice', () => {
    const geometry: MultiLineString = {
      type: 'MultiLineString',
      coordinates: [
        [
          [35, 31],
          [35.1, 31.1],
        ],
        [[36, 32]],
      ],
    };
    const original = structuredClone(geometry.coordinates);
    reverseGeometry(geometry);
    reverseGeometry(geometry);
    assert.deepEqual(geometry.coordinates, original);
  });
});

describe('parseRelationRequest', () => {
  it('parses markerDiff "0" (string) as no markers', () => {
    const actual = parseRelationRequest({
      relationId: '12345',
      markerDiff: '0',
    });
    assert.deepEqual(actual, {
      relationId: 12345,
      markerDiff: 0,
    });
  });

  it('parses markerDiff 0 (number) as no markers', () => {
    const actual = parseRelationRequest({
      relationId: '12345',
      markerDiff: 0,
    });
    assert.deepEqual(actual, {
      relationId: 12345,
      markerDiff: 0,
    });
  });
});

describe('getRelationData markers', () => {
  afterEach(() => mock.restoreAll());

  /*
   * Stubs the OSM API with a relation of a single way that has two nodes on
   * the equator, about 2505m apart.
   */
  function mockLongSegment() {
    const timestamp = '2026-01-01T00:00:00Z';
    const osmJson = {
      elements: [
        {type: 'node', id: 1, lat: 0, lon: 0},
        {type: 'node', id: 2, lat: 0, lon: 0.0225},
        {type: 'way', id: 10, nodes: [1, 2]},
        {
          type: 'relation',
          id: 12345,
          timestamp,
          members: [{type: 'way', ref: 10, role: ''}],
          tags: {type: 'route', route: 'hiking', name: 'Test'},
        },
      ],
    };
    mock.method(globalThis, 'fetch', () =>
      Promise.resolve(Response.json(osmJson)),
    );
  }

  it('creates no markers when markerDiff is 0', async () => {
    mockLongSegment();
    const {markers} = await getRelationData({
      relationId: 12345,
      markerDiff: 0,
    });
    assert.deepEqual(markers, []);
  });

  it('creates every marker inside a segment longer than markerDiff', async () => {
    mockLongSegment();
    const {markers} = await getRelationData({
      relationId: 12345,
      markerDiff: 1000,
    });
    assert.deepEqual(
      markers.map(({properties}) => properties.marker),
      [0, 1, 2],
    );
    // One degree of longitude on the equator is about 111,319.49m.
    markers.forEach(({geometry}, i) => {
      const [lon, lat] = geometry.coordinates;
      assert.ok(Math.abs(lon - (i * 1000) / 111319.49) < 1e-6);
      assert.ok(Math.abs(lat) < 1e-6);
    });
  });

  it('rejects a markerDiff that would create more than 10,000 markers', async () => {
    mockLongSegment();
    await assert.rejects(
      getRelationData({relationId: 12345, markerDiff: 0.25}),
      BadRequestError,
    );
  });

  it('allows a markerDiff that stays just under 10,000 markers', async () => {
    mockLongSegment();
    const {markers} = await getRelationData({
      relationId: 12345,
      markerDiff: 0.2506,
    });
    assert.ok(markers.length > 9_900 && markers.length <= 10_000);
  });
});
