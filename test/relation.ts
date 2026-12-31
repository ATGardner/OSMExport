import assert from 'node:assert/strict';
import {beforeEach, describe, it, mock} from 'node:test';
import {inspect} from 'node:util';
import type {Feature, LineString, MultiLineString, Position} from 'geojson';
import {BadRequestError, NotFoundError} from '../src/errors.ts';
import type {observeRelationPoints} from '../src/metrics.ts';
import type {getFullRelation} from '../src/osm/osmWrapper.ts';

const getFullRelationMock = mock.fn<typeof getFullRelation>();
const observeRelationPointsMock = mock.fn<typeof observeRelationPoints>();

/*
 * Module mocks only apply to imports that happen after them, and static
 * imports are hoisted above everything, so `relation.ts` has to be imported
 * dynamically here.
 */
mock.module('../src/osm/osmWrapper.ts', {
  exports: {getFullRelation: getFullRelationMock},
});
mock.module('../src/metrics.ts', {
  exports: {observeRelationPoints: observeRelationPointsMock},
});

const {getRelationData, parseRelationRequest, reverseGeometry, waysOf} =
  await import('../src/relation.ts');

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
  function rejects(query: Record<string, unknown>, message: string) {
    assert.throws(() => parseRelationRequest(query), {
      name: 'BadRequestError',
      message,
    });
  }

  it('leaves absent optional params off', () => {
    assert.deepEqual(parseRelationRequest({relationId: '12345'}), {
      relationId: 12345,
    });
  });

  it('parses every param from its query string form', () => {
    assert.deepEqual(
      parseRelationRequest({
        relationId: '12345',
        segmentLimit: '9000',
        markerDiff: '1609.34',
        reverse: '1',
      }),
      {
        relationId: 12345,
        segmentLimit: 9000,
        markerDiff: 1609.34,
        reverse: true,
      },
    );
  });

  it('ignores unknown params', () => {
    assert.deepEqual(parseRelationRequest({relationId: '1', other: 'x'}), {
      relationId: 1,
    });
  });

  describe('relationId', () => {
    for (const value of ['12345', 12345]) {
      it(`accepts ${inspect(value)}`, () => {
        assert.equal(
          parseRelationRequest({relationId: value}).relationId,
          12345,
        );
      });
    }

    it('rejects a missing value', () => {
      rejects({}, '"relationId" must be a numeric OSM relation id');
    });

    const invalid = [
      null,
      '',
      ' ',
      'abc',
      '12abc',
      '0',
      0,
      '-5',
      -5,
      '1.5',
      1.5,
      NaN,
      Infinity,
      '9007199254740992',
      true,
      ['5'],
      {},
    ];
    for (const value of invalid) {
      it(`rejects ${inspect(value)}`, () => {
        rejects(
          {relationId: value},
          '"relationId" must be a numeric OSM relation id',
        );
      });
    }
  });

  for (const name of ['segmentLimit', 'markerDiff'] as const) {
    describe(name, () => {
      const valid: [unknown, number][] = [
        ['0', 0],
        [0, 0],
        ['1000', 1000],
        [1000, 1000],
        ['0.5', 0.5],
      ];
      for (const [value, expected] of valid) {
        it(`accepts ${inspect(value)}`, () => {
          const actual = parseRelationRequest({relationId: '1', [name]: value});
          assert.deepEqual(actual, {relationId: 1, [name]: expected});
        });
      }

      const invalid = [
        null,
        '',
        ' ',
        'abc',
        '-1',
        -1,
        NaN,
        'Infinity',
        Infinity,
        true,
        ['5'],
        {},
      ];
      for (const value of invalid) {
        it(`rejects ${inspect(value)}`, () => {
          rejects(
            {relationId: '1', [name]: value},
            `"${name}" must be a non-negative number`,
          );
        });
      }
    });
  }

  describe('reverse', () => {
    const valid: [string, boolean][] = [
      ['1', true],
      ['true', true],
      ['0', false],
      ['false', false],
    ];
    for (const [value, expected] of valid) {
      it(`parses "${value}" as ${expected}`, () => {
        const actual = parseRelationRequest({relationId: '1', reverse: value});
        assert.deepEqual(actual, {relationId: 1, reverse: expected});
      });
    }

    for (const value of [null, '', 'yes', 'TRUE', '2', ['1'], {}]) {
      it(`rejects ${inspect(value)}`, () => {
        rejects(
          {relationId: '1', reverse: value},
          '"reverse" must be "0", "1", "true" or "false"',
        );
      });
    }
  });
});

describe('getRelationData', () => {
  // Midday, so that the local date in the file name is the same in most zones.
  const timestamp = '2026-01-02T12:00:00Z';
  // One degree of longitude on the equator.
  const METERS_PER_DEGREE = 111319.49;
  // Two points on the equator, about 2505m apart.
  const longSegment: LineString = {
    type: 'LineString',
    coordinates: [
      [0, 0],
      [0.0225, 0],
    ],
  };

  function relationFeature(
    geometry: LineString | MultiLineString,
    properties: Record<string, string> = {},
  ): Feature {
    return {
      type: 'Feature',
      id: 'relation/12345',
      geometry,
      properties: {name: 'Test', timestamp, ...properties},
    };
  }

  // Cloned because `reverse` modifies the geometry it is given in place.
  function mockFeatures(...features: Feature[]) {
    getFullRelationMock.mock.mockImplementation(() =>
      Promise.resolve({
        type: 'FeatureCollection',
        features: structuredClone(features),
      }),
    );
  }

  // The markers' positions, as whole meters along the equator.
  function metersOf(markers: {geometry: {coordinates: Position}}[]) {
    return markers.map(({geometry}) =>
      Math.round(geometry.coordinates[0] * METERS_PER_DEGREE),
    );
  }

  beforeEach(() => {
    getFullRelationMock.mock.resetCalls();
    observeRelationPointsMock.mock.resetCalls();
    mockFeatures(relationFeature(longSegment));
  });

  it('requests the relation by its id', async () => {
    await getRelationData({relationId: 12345});
    assert.deepEqual(
      getFullRelationMock.mock.calls.map((call) => call.arguments),
      [[12345]],
    );
  });

  it('returns the relation and its details', async () => {
    const {
      relation,
      name,
      timestamp: actual,
      baseFileName,
    } = await getRelationData({relationId: 12345});
    assert.deepEqual(relation, relationFeature(longSegment));
    assert.equal(name, 'Test');
    assert.equal(actual, timestamp);
    assert.equal(baseFileName, 'Test-26-01-02');
  });

  it('prefers the English name', async () => {
    mockFeatures(relationFeature(longSegment, {'name:en': 'English'}));
    const {name, baseFileName} = await getRelationData({relationId: 12345});
    assert.equal(name, 'English');
    assert.equal(baseFileName, 'English-26-01-02');
  });

  it('picks the relation out of the other features', async () => {
    const way = {...relationFeature(longSegment), id: 'way/10'};
    const numeric = {...relationFeature(longSegment), id: 12345};
    mockFeatures(way, numeric, relationFeature(longSegment));
    const {relation} = await getRelationData({relationId: 12345});
    assert.equal(relation.id, 'relation/12345');
  });

  it('observes the number of points across all segments', async () => {
    mockFeatures(
      relationFeature({
        type: 'MultiLineString',
        coordinates: [
          [
            [0, 0],
            [0.001, 0],
          ],
          [
            [0.001, 0],
            [0.002, 0],
            [0.003, 0],
          ],
        ],
      }),
    );
    await getRelationData({relationId: 12345});
    assert.deepEqual(
      observeRelationPointsMock.mock.calls.map((call) => call.arguments),
      [[5]],
    );
  });

  describe('errors', () => {
    it('passes on an error from fetching the relation', async () => {
      const error = new NotFoundError('Relation 12345 was not found');
      getFullRelationMock.mock.mockImplementation(() => Promise.reject(error));
      await assert.rejects(
        getRelationData({relationId: 12345}),
        (actual) => actual === error,
      );
    });

    it('throws when there are no features', async () => {
      mockFeatures();
      await assert.rejects(getRelationData({relationId: 12345}), {
        message: 'No relation feature found for 12345',
      });
    });

    it('throws when none of the features is a relation', async () => {
      mockFeatures({...relationFeature(longSegment), id: 'way/10'});
      await assert.rejects(getRelationData({relationId: 12345}), {
        message: 'No relation feature found for 12345',
      });
    });
  });

  describe('reverse', () => {
    it('keeps the original direction by default', async () => {
      const {relation} = await getRelationData({relationId: 12345});
      assert.deepEqual(relation.geometry, longSegment);
    });

    it('reverses the relation, and starts the markers from its end', async () => {
      const {relation, markers} = await getRelationData({
        relationId: 12345,
        reverse: true,
      });
      assert.deepEqual(relation.geometry.coordinates, [
        [0.0225, 0],
        [0, 0],
      ]);
      assert.deepEqual(metersOf(markers), [2505, 1505, 505]);
    });
  });

  describe('markers', () => {
    it('creates no markers when markerDiff is 0', async () => {
      const {markers} = await getRelationData({
        relationId: 12345,
        markerDiff: 0,
      });
      assert.deepEqual(markers, []);
    });

    it('creates every marker inside a segment longer than markerDiff', async () => {
      const {markers} = await getRelationData({
        relationId: 12345,
        markerDiff: 500,
      });
      assert.deepEqual(
        markers.map(({properties}) => properties.marker),
        [0, 1, 2, 3, 4, 5],
      );
      assert.deepEqual(metersOf(markers), [0, 500, 1000, 1500, 2000, 2500]);
      for (const {geometry} of markers) {
        assert.ok(Math.abs(geometry.coordinates[1]) < 1e-6);
      }
    });

    it('places a marker every 1000m by default', async () => {
      const {markers} = await getRelationData({relationId: 12345});
      assert.deepEqual(metersOf(markers), [0, 1000, 2000]);
    });

    it('creates only the first marker on a route shorter than markerDiff', async () => {
      const {markers} = await getRelationData({
        relationId: 12345,
        markerDiff: 3000,
      });
      assert.deepEqual(metersOf(markers), [0]);
    });

    it('accumulates the distance over points and segments', async () => {
      mockFeatures(
        relationFeature({
          type: 'MultiLineString',
          coordinates: [
            [
              [0, 0],
              [0.006, 0],
              [0.012, 0],
            ],
            [
              [0.012, 0],
              [0.0225, 0],
            ],
          ],
        }),
      );
      const {markers} = await getRelationData({relationId: 12345});
      assert.deepEqual(
        markers.map(({properties}) => properties.marker),
        [0, 1, 2],
      );
      assert.deepEqual(metersOf(markers), [0, 1000, 2000]);
    });

    it('creates no markers for an empty geometry', async () => {
      mockFeatures(relationFeature({type: 'LineString', coordinates: []}));
      const {markers} = await getRelationData({relationId: 12345});
      assert.deepEqual(markers, []);
    });

    it('rejects a markerDiff that would create more than 10,000 markers', async () => {
      await assert.rejects(
        getRelationData({relationId: 12345, markerDiff: 0.25}),
        BadRequestError,
      );
    });

    it('allows a markerDiff that stays just under 10,000 markers', async () => {
      const {markers} = await getRelationData({
        relationId: 12345,
        markerDiff: 0.2506,
      });
      assert.ok(markers.length > 9_900 && markers.length <= 10_000);
    });
  });
});
