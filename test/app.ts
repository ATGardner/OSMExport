import assert from 'node:assert/strict';
import {Server} from 'node:http';
import type {AddressInfo} from 'node:net';
import {after, beforeEach, describe, it, mock} from 'node:test';
import type {RequestHandler} from 'express';
import {BadRequestError, NotFoundError} from '../src/errors.ts';
import type {RelationExporter} from '../src/relation.ts';

const logger = {
  info: mock.fn(),
  warn: mock.fn(),
  error: mock.fn(),
  profile: mock.fn(),
};
const metricsMiddleware = mock.fn<RequestHandler>((_req, _res, next) => next());
const startMetricsServer = mock.fn();
const stopMetricsServer = mock.fn();
const exporters = {
  gpx: mock.fn<RelationExporter>(),
  kml: mock.fn<RelationExporter>(),
  kmz: mock.fn<RelationExporter>(),
};
const formats = ['gpx', 'kml', 'kmz'] as const;

// Module mocks only apply to imports that happen after them.
mock.module('../src/logger.ts', {exports: {getLogger: () => logger}});
mock.module('../src/metrics.ts', {
  exports: {
    metricsMiddleware,
    observeRelationPoints: mock.fn(),
    startMetricsServer,
    stopMetricsServer,
  },
});
// Only `parseRelationRequest` is needed from the real `relation.ts`.
mock.module('../src/osm/osmWrapper.ts', {
  exports: {getFullRelation: mock.fn()},
});
mock.module('../src/osm2gpx.ts', {exports: {getRelationGpx: exporters.gpx}});
mock.module('../src/osm2kml.ts', {
  exports: {getRelationKml: exporters.kml, getRelationKmz: exporters.kmz},
});

/*
 * `app.ts` starts listening as soon as it is imported and exports nothing, so
 * the server is picked up from its call to `listen`, and the shutdown handler
 * by comparing the listeners: emitting a real SIGTERM would also reach the
 * test runner's own.
 */
process.env.PORT = '0';
// Stops Express from printing the errors that reach its own handler.
process.env.NODE_ENV = 'test';
const listen = mock.method(Server.prototype, 'listen');
const listenersBefore = process.listeners('SIGTERM');
await import('../src/app.ts');
const [onSigterm] = process
  .listeners('SIGTERM')
  .filter((listener) => !listenersBefore.includes(listener));
const server = listen.mock.calls[0].this as Server;
listen.mock.restore();
if (!server.listening) {
  await new Promise((resolve) => {
    server.once('listening', resolve);
  });
}
const {port} = server.address() as AddressInfo;

function get(path: string, init?: RequestInit) {
  return fetch(`http://127.0.0.1:${port}${path}`, init);
}

beforeEach(() => {
  for (const fn of [
    ...Object.values(logger),
    ...Object.values(exporters),
    metricsMiddleware,
  ]) {
    fn.mock.resetCalls();
  }
  for (const format of formats) {
    exporters[format].mock.mockImplementation(() =>
      Promise.resolve({
        fileName: `Trail-26-01-02.${format}`,
        contentType: `application/x-${format}`,
        body: `${format} body`,
      }),
    );
  }
});

describe('App', () => {
  // For when a test fails before the shutdown ones close it.
  after(() => {
    process.removeListener('SIGTERM', onSigterm);
    server.closeAllConnections();
    server.close();
  });

  it('starts the metrics server', () => {
    assert.equal(startMetricsServer.mock.callCount(), 1);
  });

  for (const format of formats) {
    describe(`/osm2${format}`, () => {
      it('sends the export as an attachment', async () => {
        const response = await get(`/osm2${format}?relationId=12345`);
        assert.equal(response.status, 200);
        assert.equal(
          response.headers.get('Content-Type')?.split(';')[0],
          `application/x-${format}`,
        );
        assert.equal(
          response.headers.get('Content-Disposition'),
          `attachment; filename="Trail-26-01-02.${format}"; filename*=UTF-8''Trail-26-01-02.${format}`,
        );
        assert.equal(await response.text(), `${format} body`);
      });

      it('calls only its own exporter, with the parsed request', async () => {
        await get(
          `/osm2${format}?relationId=12345&markerDiff=500&segmentLimit=9000&reverse=1`,
        );
        for (const other of formats) {
          assert.deepEqual(
            exporters[other].mock.calls.map((call) => call.arguments),
            other === format
              ? [
                  [
                    {
                      relationId: 12345,
                      markerDiff: 500,
                      segmentLimit: 9000,
                      reverse: true,
                    },
                  ],
                ]
              : [],
          );
        }
      });
    });
  }

  it('sends a binary body unchanged', async () => {
    const body = Buffer.from([0x50, 0x4b, 0x00, 0xff, 0x80]);
    exporters.kmz.mock.mockImplementation(() =>
      Promise.resolve({fileName: 'a.kmz', contentType: 'application/x', body}),
    );
    const response = await get('/osm2kmz?relationId=1');
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), body);
  });

  describe('file name', () => {
    async function dispositionOf(fileName: string) {
      exporters.gpx.mock.mockImplementation(() =>
        Promise.resolve({fileName, contentType: 'text/xml', body: ''}),
      );
      const response = await get('/osm2gpx?relationId=1');
      assert.equal(response.status, 200);
      return response.headers.get('Content-Disposition');
    }

    it('encodes spaces', async () => {
      assert.equal(
        await dispositionOf('My Trail.gpx'),
        `attachment; filename="My%20Trail.gpx"; filename*=UTF-8''My%20Trail.gpx`,
      );
    });

    it('escapes characters that are special in a path or header', async () => {
      assert.equal(
        await dispositionOf('Café: a/b"\r\nX-Evil.gpx'),
        `attachment; filename="Cafe%20ab%20X-Evil.gpx"; filename*=UTF-8''Caf%C3%A9%3A%20a%2Fb%22%0D%0AX-Evil.gpx`,
      );
    });

    it('escapes what encodeURIComponent leaves but the header does not allow', async () => {
      const disposition = await dispositionOf("It's (a) *trail*.gpx");
      assert.equal(
        disposition?.split("UTF-8''")[1],
        'It%27s%20%28a%29%20%2Atrail%2A.gpx',
      );
    });

    it('keeps the original name next to a transliterated one', async () => {
      const disposition = await dispositionOf('שביל ישראל.gpx');
      const [fallback, original] =
        disposition?.split("; filename*=UTF-8''") ?? [];
      assert.match(fallback, /^attachment; filename="[a-z]+%20[a-z]+\.gpx"$/i);
      assert.equal(decodeURIComponent(original), 'שביל ישראל.gpx');
    });
  });

  describe('errors', () => {
    async function assertError(
      response: Response,
      status: number,
      message: string,
    ) {
      assert.equal(response.status, status);
      assert.match(response.headers.get('Content-Type') ?? '', /^text\/plain/);
      assert.equal(response.headers.get('Content-Disposition'), null);
      assert.equal(await response.text(), message);
    }

    function failWith(error: Error) {
      exporters.gpx.mock.mockImplementation(() => Promise.reject(error));
    }

    function assertLogged(level: 'warn' | 'error') {
      assert.deepEqual(
        [logger.warn.mock.callCount(), logger.error.mock.callCount()],
        level === 'warn' ? [1, 0] : [0, 1],
      );
    }

    const invalidQueries = [
      ['', '"relationId" must be a numeric OSM relation id'],
      ['?relationId=abc', '"relationId" must be a numeric OSM relation id'],
      [
        '?relationId=1&relationId=2',
        '"relationId" must be a numeric OSM relation id',
      ],
      [
        '?relationId=1&markerDiff=-1',
        '"markerDiff" must be a non-negative number',
      ],
    ];
    for (const [query, message] of invalidQueries) {
      it(`answers 400 to "/osm2gpx${query}", without exporting`, async () => {
        await assertError(await get(`/osm2gpx${query}`), 400, message);
        assert.equal(exporters.gpx.mock.callCount(), 0);
        assertLogged('warn');
      });
    }

    it('answers 400 when the exporter rejects the request', async () => {
      failWith(new BadRequestError('too many markers'));
      const response = await get('/osm2gpx?relationId=1');
      await assertError(response, 400, 'too many markers');
      assertLogged('warn');
    });

    it('answers 404 when the relation is missing', async () => {
      failWith(new NotFoundError('Relation 1 was not found'));
      const response = await get('/osm2gpx?relationId=1');
      await assertError(response, 404, 'Relation 1 was not found');
      assertLogged('warn');
    });

    it('answers 500 to anything else, without exposing the error', async () => {
      failWith(new Error('secret'));
      const response = await get('/osm2gpx?relationId=1');
      await assertError(response, 500, 'An error occurred');
      assertLogged('error');
    });

    it('stops profiling the request when it fails', async () => {
      failWith(new Error('failed'));
      await get('/osm2gpx?relationId=12345');
      assert.deepEqual(
        logger.profile.mock.calls.map((call) => call.arguments as unknown[]),
        [[12345], [12345]],
      );
    });

    it('drops the connection if the response has already started', async () => {
      metricsMiddleware.mock.mockImplementationOnce((_req, res, next) => {
        res.write('partial');
        next(new Error('failed'));
      });
      await assert.rejects(async () => {
        const response = await get('/osm2gpx?relationId=1');
        await response.text();
      });
      assertLogged('error');
    });

    it('answers 404 to an unknown path', async () => {
      const response = await get('/unknown');
      assert.equal(response.status, 404);
      await response.text();
    });
  });

  describe('metrics', () => {
    it('counts exports and unknown paths', async () => {
      await (await get('/osm2gpx?relationId=1')).text();
      await (await get('/unknown')).text();
      assert.equal(metricsMiddleware.mock.callCount(), 2);
    });

    it('does not count health probes', async () => {
      const responses = [await get('/healthz'), await get('/readyz')];
      assert.deepEqual(
        responses.map(({status}) => status),
        [200, 200],
      );
      assert.equal(metricsMiddleware.mock.callCount(), 0);
    });
  });

  // Last, since the server does not come back from it.
  describe('shutdown', () => {
    it('drains for 10 seconds before it stops listening', async (t) => {
      t.mock.timers.enable({apis: ['setTimeout']});
      onSigterm('SIGTERM');
      t.mock.timers.tick(9_999);
      assert.equal(server.listening, true);
      assert.equal(stopMetricsServer.mock.callCount(), 0);

      const ready = await get('/readyz');
      assert.equal(ready.status, 503);
      assert.deepEqual(await ready.json(), {status: 'draining'});
      const response = await get('/osm2gpx?relationId=1');
      assert.equal(response.status, 200);
      await response.text();

      t.mock.timers.tick(1);
      assert.equal(server.listening, false);
      assert.equal(stopMetricsServer.mock.callCount(), 1);
    });
  });
});
