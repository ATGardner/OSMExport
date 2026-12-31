import assert from 'node:assert/strict';
import {beforeEach, describe, it, mock} from 'node:test';
import type {observeExportSize} from '../src/metrics.ts';
import type {
  MarkerFeature,
  RelationData,
  RelationFeature,
  getRelationData,
} from '../src/relation.ts';

const getRelationDataMock = mock.fn<typeof getRelationData>();
const observeExportSizeMock = mock.fn<typeof observeExportSize>();

// The real `waysOf`, imported before `relation.ts` is mocked.
const {waysOf} = await import('../src/relation.ts');

// Module mocks only apply to imports that happen after them.
mock.module('../src/relation.ts', {
  exports: {getRelationData: getRelationDataMock, waysOf},
});
mock.module('../src/metrics.ts', {
  exports: {observeExportSize: observeExportSizeMock},
});

const {getRelationGpx} = await import('../src/osm2gpx.ts');

const timestamp = '2026-01-02T12:00:00Z';

const relation: RelationFeature = {
  type: 'Feature',
  id: 'relation/12345',
  properties: {name: 'Local', 'name:en': 'English', timestamp},
  geometry: {
    type: 'MultiLineString',
    coordinates: [
      [
        [35, 31],
        [35.1, 31.1],
        [35.2, 31.2],
      ],
      [
        [36, 32],
        [36.1, 32.1],
      ],
    ],
  },
};

const markers: MarkerFeature[] = [
  {
    type: 'Feature',
    properties: {marker: 0},
    geometry: {type: 'Point', coordinates: [35, 31]},
  },
  {
    type: 'Feature',
    properties: {marker: 1},
    geometry: {type: 'Point', coordinates: [35.05, 31.05]},
  },
];

function mockData(overrides: Partial<RelationData> = {}) {
  getRelationDataMock.mock.mockImplementation(() =>
    Promise.resolve({
      relation,
      markers,
      name: 'English',
      timestamp,
      baseFileName: 'English-26-01-02',
      ...overrides,
    }),
  );
}

beforeEach(() => {
  getRelationDataMock.mock.resetCalls();
  observeExportSizeMock.mock.resetCalls();
  mockData();
});

async function gpxOf(segmentLimit?: number) {
  const {body} = await getRelationGpx({relationId: 12345, segmentLimit});
  assert.ok(typeof body === 'string');
  return body;
}

// Every track, as its name and its points' `lat,lon`.
function tracksOf(gpx: string) {
  return [...gpx.matchAll(/<trk>.*?<\/trk>/gs)].map(([track]) => ({
    name: /<name>(.*?)<\/name>/.exec(track)?.[1],
    points: [...track.matchAll(/<trkpt lat="(.*?)" lon="(.*?)">/g)].map(
      ([, lat, lon]) => `${lat},${lon}`,
    ),
  }));
}

describe('getRelationGpx', () => {
  it('passes the request on', async () => {
    const request = {relationId: 12345, markerDiff: 500, reverse: true};
    await getRelationGpx(request);
    assert.deepEqual(
      getRelationDataMock.mock.calls.map((call) => call.arguments),
      [[request]],
    );
  });

  it('returns the file name, content type and body', async () => {
    const {fileName, contentType, body} = await getRelationGpx({
      relationId: 12345,
    });
    assert.equal(fileName, 'English-26-01-02.gpx');
    assert.equal(contentType, 'application/xml');
    assert.ok(typeof body === 'string');
    assert.match(body, /^<\?xml version="1.0" encoding="UTF-8"\?>\n<gpx /);
    assert.match(body, /<gpx creator="OpenStreetMap relation export"/);
  });

  it('describes the relation in the metadata', async () => {
    const gpx = await gpxOf();
    assert.match(gpx, /<desc>Data extracted from OSM<\/desc>/);
    assert.match(gpx, /<time>2026-01-02T12:00:00.000Z<\/time>/);
  });

  it('escapes the relation name', async () => {
    mockData({
      relation: {...relation, properties: {name: 'שביל & <b>', timestamp}},
    });
    assert.match(await gpxOf(), /<name>שביל &amp; &lt;b&gt;<\/name>/);
  });

  it('adds a numbered way point per marker', async () => {
    const wayPoints = [
      ...(await gpxOf()).matchAll(
        /<wpt lat="(.*?)" lon="(.*?)">\s*<name>(.*?)<\/name>\s*<\/wpt>/g,
      ),
    ].map((match) => match.slice(1));
    assert.deepEqual(wayPoints, [
      ['31', '35', '0'],
      ['31.05', '35.05', '1'],
    ]);
  });

  // A `wpt` without coordinates is not valid GPX.
  it('adds no way points when there are no markers', async () => {
    mockData({markers: []});
    assert.doesNotMatch(await gpxOf(), /<wpt/);
  });

  it('observes the export size', async () => {
    const gpx = await gpxOf();
    assert.deepEqual(
      observeExportSizeMock.mock.calls.map((call) => call.arguments),
      [['gpx', gpx]],
    );
  });

  it('passes on an error from getting the relation', async () => {
    const error = new Error('failed');
    getRelationDataMock.mock.mockImplementation(() => Promise.reject(error));
    await assert.rejects(
      getRelationGpx({relationId: 12345}),
      (actual) => actual === error,
    );
    assert.equal(observeExportSizeMock.mock.callCount(), 0);
  });

  describe('tracks', () => {
    const wholeWays = [
      {name: 'way0-seg0', points: ['31,35', '31.1,35.1', '31.2,35.2']},
      {name: 'way1-seg0', points: ['32,36', '32.1,36.1']},
    ];

    it('creates a single track for a LineString', async () => {
      const geometry = {
        type: 'LineString' as const,
        coordinates: [
          [35, 31],
          [35.1, 31.1],
        ],
      };
      mockData({relation: {...relation, geometry}});
      assert.deepEqual(tracksOf(await gpxOf()), [
        {name: 'way0-seg0', points: ['31,35', '31.1,35.1']},
      ]);
    });

    it('keeps each way whole by default', async () => {
      assert.deepEqual(tracksOf(await gpxOf()), wholeWays);
    });

    // 3 is exactly the length of the longest way.
    for (const limit of [0, 1, 3, 9000]) {
      it(`keeps each way whole with a segmentLimit of ${limit}`, async () => {
        assert.deepEqual(tracksOf(await gpxOf(limit)), wholeWays);
      });
    }

    it('splits a way that is longer than segmentLimit', async () => {
      assert.deepEqual(tracksOf(await gpxOf(2)), [
        {name: 'way0-seg0', points: ['31,35', '31.1,35.1']},
        {name: 'way0-seg1', points: ['31.2,35.2']},
        {name: 'way1-seg0', points: ['32,36', '32.1,36.1']},
      ]);
    });
  });
});
