import assert from 'node:assert/strict';
import {beforeEach, describe, it, mock} from 'node:test';
import {inflateRawSync} from 'node:zlib';
import type {observeExportSize} from '../src/metrics.ts';
import type {
  MarkerFeature,
  RelationData,
  RelationFeature,
  getRelationData,
} from '../src/relation.ts';

const getRelationDataMock = mock.fn<typeof getRelationData>();
const observeExportSizeMock = mock.fn<typeof observeExportSize>();

// Module mocks only apply to imports that happen after them.
mock.module('../src/relation.ts', {
  exports: {getRelationData: getRelationDataMock},
});
mock.module('../src/metrics.ts', {
  exports: {observeExportSize: observeExportSizeMock},
});

const {getRelationKml, getRelationKmz} = await import('../src/osm2kml.ts');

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

async function kmlOf() {
  const {body} = await getRelationKml({relationId: 12345});
  assert.ok(typeof body === 'string');
  return body;
}

async function kmzOf() {
  const {body} = await getRelationKmz({relationId: 12345});
  assert.ok(Buffer.isBuffer(body));
  return body;
}

/*
 * Reads a zip that holds a single deflated entry, by way of its central
 * directory. The offsets are those of the zip format, for an archive without
 * a trailing comment.
 */
function unzip(zip: Buffer) {
  const end = zip.length - 22;
  assert.equal(zip.readUInt32LE(end), 0x06054b50);
  assert.equal(zip.readUInt16LE(end + 10), 1, 'expected a single entry');
  const entry = zip.readUInt32LE(end + 16);
  const compressedSize = zip.readUInt32LE(entry + 20);
  const nameLength = zip.readUInt16LE(entry + 28);
  const local = zip.readUInt32LE(entry + 42);
  const data =
    local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
  return {
    name: zip.toString('utf8', entry + 46, entry + 46 + nameLength),
    content: inflateRawSync(zip.subarray(data, data + compressedSize)).toString(
      'utf8',
    ),
  };
}

for (const [name, exporter] of Object.entries({
  getRelationKml,
  getRelationKmz,
})) {
  describe(`${name} request`, () => {
    it('passes the request on', async () => {
      const request = {relationId: 12345, markerDiff: 500, reverse: true};
      await exporter(request);
      assert.deepEqual(
        getRelationDataMock.mock.calls.map((call) => call.arguments),
        [[request]],
      );
    });

    it('passes on an error from getting the relation', async () => {
      const error = new Error('failed');
      getRelationDataMock.mock.mockImplementation(() => Promise.reject(error));
      await assert.rejects(
        exporter({relationId: 12345}),
        (actual) => actual === error,
      );
      assert.equal(observeExportSizeMock.mock.callCount(), 0);
    });
  });
}

describe('getRelationKml', () => {
  it('returns the file name, content type and body', async () => {
    const {fileName, contentType, body} = await getRelationKml({
      relationId: 12345,
    });
    assert.equal(fileName, 'English-26-01-02.kml');
    assert.equal(contentType, 'application/vnd.google-earth.kml+xml');
    assert.ok(typeof body === 'string');
    assert.match(body, /^<\?xml version="1.0" encoding="UTF-8"\?>\n<kml /);
  });

  it('creates one placemark for the trail, keeping its gaps', async () => {
    mockData({markers: []});
    const kml = await kmlOf();
    assert.equal(kml.match(/<Placemark/g)?.length, 1);
    assert.match(kml, /<name>English<\/name>/);
    assert.match(kml, /<description>Data extracted from OSM<\/description>/);
    const lines = [
      ...kml.matchAll(
        /<LineString><coordinates>(.*?)<\/coordinates><\/LineString>/gs,
      ),
    ].map(([, coordinates]) => coordinates.split('\n'));
    assert.deepEqual(lines, [
      ['35,31', '35.1,31.1', '35.2,31.2'],
      ['36,32', '36.1,32.1'],
    ]);
  });

  it('exposes only the timestamp, and not the OSM id', async () => {
    const kml = await kmlOf();
    assert.deepEqual(
      [...kml.matchAll(/<Data name="(.*?)"><value>(.*?)<\/value>/g)].map(
        (match) => match.slice(1),
      ),
      [['timestamp', timestamp]],
    );
    assert.doesNotMatch(kml, /relation\/12345/);
  });

  it('escapes the name', async () => {
    mockData({name: 'שביל & <b>'});
    const kml = await kmlOf();
    assert.match(kml, /<name>שביל &(amp|#x26);/);
    assert.doesNotMatch(kml, /<b>/);
  });

  it('puts the numbered markers in their own folder', async () => {
    const [, folder] =
      /<Folder>(.*?)<\/Folder>/s.exec(await kmlOf()) ??
      assert.fail('expected a folder');
    assert.match(folder, /^\s*<name>Markers<\/name>/);
    const placemarks = [
      ...folder.matchAll(
        /<Placemark>\s*<name>(.*?)<\/name>.*?<Point><coordinates>(.*?)<\/coordinates>/gs,
      ),
    ].map((match) => match.slice(1));
    assert.deepEqual(placemarks, [
      ['0', '35,31'],
      ['1', '35.05,31.05'],
    ]);
  });

  it('leaves the folder out when there are no markers', async () => {
    mockData({markers: []});
    assert.doesNotMatch(await kmlOf(), /<Folder/);
  });

  it('observes the export size', async () => {
    const kml = await kmlOf();
    assert.deepEqual(
      observeExportSizeMock.mock.calls.map((call) => call.arguments),
      [['kml', kml]],
    );
  });
});

describe('getRelationKmz', () => {
  it('returns the file name and content type', async () => {
    const {fileName, contentType} = await getRelationKmz({relationId: 12345});
    assert.equal(fileName, 'English-26-01-02.kmz');
    assert.equal(contentType, 'application/vnd.google-earth.kmz');
  });

  it('zips the same KML as doc.kml', async () => {
    mockData({name: 'שביל'});
    assert.deepEqual(unzip(await kmzOf()), {
      name: 'doc.kml',
      content: await kmlOf(),
    });
  });

  it('creates identical files for an unchanged relation', async (t) => {
    t.mock.timers.enable({apis: ['Date'], now: new Date('2026-06-01')});
    const first = await kmzOf();
    t.mock.timers.setTime(new Date('2026-07-01').getTime());
    assert.deepEqual(await kmzOf(), first);
  });

  it('observes the size of the zipped file', async () => {
    const kmz = await kmzOf();
    assert.deepEqual(
      observeExportSizeMock.mock.calls.map((call) => call.arguments),
      [['kmz', kmz]],
    );
  });
});
