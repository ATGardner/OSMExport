import assert from 'node:assert/strict';
import {beforeEach, describe, it, mock} from 'node:test';
import osm2geojson from 'osm2geojson-lite';
import {NotFoundError} from '../src/errors.ts';
import type {fetchRelation} from '../src/osm/osmApi.ts';

const fetchRelationMock = mock.fn<typeof fetchRelation>();
/*
 * Runs the real converter unless a test overrides it, because its output is
 * what `relation.ts` depends on.
 */
const osm2geojsonMock = mock.fn(osm2geojson);

// Module mocks only apply to imports that happen after them.
mock.module('../src/osm/osmApi.ts', {
  exports: {fetchRelation: fetchRelationMock},
});
mock.module('osm2geojson-lite', {exports: {default: osm2geojsonMock}});

const {getFullRelation} = await import('../src/osm/osmWrapper.ts');

describe('getFullRelation', () => {
  const timestamp = '2026-01-02T12:00:00Z';
  const tags = {type: 'route', name: 'Test', 'name:en': 'English'};

  // Ways 10 and 11 share node 2, way 12 is not connected to either.
  const nodesAndWays = [
    {type: 'node', id: 1, lat: 0, lon: 0},
    {type: 'node', id: 2, lat: 0, lon: 0.01},
    {type: 'node', id: 3, lat: 0, lon: 0.02},
    {type: 'node', id: 4, lat: 0, lon: 0.05},
    {type: 'node', id: 5, lat: 0, lon: 0.06},
    {type: 'way', id: 10, nodes: [1, 2], tags: {highway: 'path'}},
    {type: 'way', id: 11, nodes: [2, 3]},
    {type: 'way', id: 12, nodes: [4, 5]},
  ];

  // Only the member ways and their nodes, which is all that `/full` returns.
  function mockRelation(...wayIds: number[]) {
    const ways = nodesAndWays.filter(
      ({type, id}) => type === 'way' && wayIds.includes(id),
    );
    const nodeIds = ways.flatMap(({nodes = []}) => nodes);
    const elements = [
      ...nodesAndWays.filter(
        ({type, id}) => type === 'node' && nodeIds.includes(id),
      ),
      ...ways,
      {
        type: 'relation',
        id: 12345,
        timestamp,
        members: wayIds.map((ref) => ({type: 'way', ref, role: ''})),
        tags,
      },
    ];
    fetchRelationMock.mock.mockImplementation(() =>
      Promise.resolve({elements}),
    );
  }

  beforeEach(() => {
    fetchRelationMock.mock.resetCalls();
    osm2geojsonMock.mock.resetCalls();
    mockRelation(10, 11);
  });

  it('fetches the relation by its id', async () => {
    await getFullRelation(12345);
    assert.deepEqual(
      fetchRelationMock.mock.calls.map((call) => call.arguments),
      [[12345]],
    );
  });

  it('returns only the relation, with the details the export reads', async () => {
    const {type, features} = await getFullRelation(12345);
    assert.equal(type, 'FeatureCollection');
    assert.deepEqual(
      features.map(({id}) => id),
      ['relation/12345'],
    );
    const [{properties}] = features;
    assert.equal(properties?.name, 'Test');
    assert.equal(properties?.['name:en'], 'English');
    assert.equal(properties?.timestamp, timestamp);
  });

  it('joins connected ways into one segment', async () => {
    const {features} = await getFullRelation(12345);
    assert.deepEqual(features[0].geometry, {
      type: 'MultiLineString',
      coordinates: [
        [
          [0, 0],
          [0.01, 0],
          [0.02, 0],
        ],
      ],
    });
  });

  it('keeps disconnected ways as separate segments', async () => {
    mockRelation(10, 12);
    const {features} = await getFullRelation(12345);
    assert.deepEqual(features[0].geometry, {
      type: 'MultiLineString',
      coordinates: [
        [
          [0, 0],
          [0.01, 0],
        ],
        [
          [0.05, 0],
          [0.06, 0],
        ],
      ],
    });
  });

  it('adds only the tagged member ways when not filtering', async () => {
    const {features} = await getFullRelation(12345, false);
    assert.deepEqual(features.map(({id}) => id).sort(), [
      'relation/12345',
      'way/10',
    ]);
  });

  it('returns no features when the response has no elements', async () => {
    fetchRelationMock.mock.mockImplementation(() =>
      Promise.resolve({elements: []}),
    );
    assert.deepEqual(await getFullRelation(12345), {
      type: 'FeatureCollection',
      features: [],
    });
  });

  describe('errors', () => {
    it('passes on an error from the API, without converting', async () => {
      const error = new NotFoundError('Relation 12345 was not found');
      fetchRelationMock.mock.mockImplementation(() => Promise.reject(error));
      await assert.rejects(
        getFullRelation(12345),
        (actual) => actual === error,
      );
      assert.equal(osm2geojsonMock.mock.callCount(), 0);
    });

    it('passes on an error from the converter', async () => {
      const error = new Error('conversion failed');
      osm2geojsonMock.mock.mockImplementationOnce(() => {
        throw error;
      });
      await assert.rejects(
        getFullRelation(12345),
        (actual) => actual === error,
      );
    });

    it('throws when the converter returns a single feature', async () => {
      osm2geojsonMock.mock.mockImplementationOnce(() => ({
        type: 'Feature',
        geometry: {type: 'Point', coordinates: [0, 0]},
        properties: {},
      }));
      await assert.rejects(getFullRelation(12345), {
        message:
          "Expected a FeatureCollection for relation '12345', got 'Feature'",
      });
    });

    it('throws when the converter returns nothing', async () => {
      osm2geojsonMock.mock.mockImplementationOnce(() => {});
      await assert.rejects(getFullRelation(12345), {
        message:
          "Expected a FeatureCollection for relation '12345', got 'undefined'",
      });
    });
  });
});
