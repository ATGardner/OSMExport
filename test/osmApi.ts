import assert from 'node:assert/strict';
import {afterEach, beforeEach, describe, it, mock} from 'node:test';
import packageJson from '../package.json' with {type: 'json'};
import type {observeOsmApiQuery} from '../src/metrics.ts';

// Only runs the query, as the real one does around its timing.
const observeOsmApiQueryMock = mock.fn(((_query, run) =>
  run()) as typeof observeOsmApiQuery);

// Module mocks only apply to imports that happen after them.
mock.module('../src/metrics.ts', {
  exports: {observeOsmApiQuery: observeOsmApiQueryMock},
});

const {fetchRelation} = await import('../src/osm/osmApi.ts');

describe('fetchRelation', () => {
  const osmJson = {version: 0.6, elements: [{type: 'relation', id: 12345}]};

  const fetchMock = mock.fn<typeof fetch>();
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    observeOsmApiQueryMock.mock.resetCalls();
    fetchMock.mock.resetCalls();
    fetchMock.mock.mockImplementation(() =>
      Promise.resolve(Response.json(osmJson)),
    );
    globalThis.fetch = fetchMock;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  function respondWith(body: string | null, init: ResponseInit) {
    fetchMock.mock.mockImplementation(() =>
      Promise.resolve(new Response(body, init)),
    );
  }

  async function rejectsWith(message: string, name = 'Error') {
    await assert.rejects(fetchRelation(12345), {name, message});
  }

  it('returns the parsed response', async () => {
    assert.deepEqual(await fetchRelation(12345), osmJson);
  });

  it('requests the full relation, identifying itself', async () => {
    await fetchRelation(12345);
    assert.deepEqual(
      fetchMock.mock.calls.map((call) => call.arguments),
      [
        [
          'https://api.openstreetmap.org/api/0.6/relation/12345/full.json',
          {headers: {'User-Agent': `OSMExport/${packageJson.version}`}},
        ],
      ],
    );
  });

  it('observes the request by its kind, not by the relation id', async () => {
    await fetchRelation(12345);
    assert.deepEqual(
      observeOsmApiQueryMock.mock.calls.map((call) => call.arguments[0]),
      ['relation'],
    );
  });

  describe('missing relations', () => {
    it('throws a NotFoundError for a 404', async () => {
      respondWith(null, {status: 404});
      await rejectsWith('Relation 12345 was not found', 'NotFoundError');
    });

    it('throws a NotFoundError for a 410, which has a blank Error header', async () => {
      respondWith(null, {status: 410, headers: {Error: ''}});
      await rejectsWith('Relation 12345 has been deleted', 'NotFoundError');
    });
  });

  describe('failed requests', () => {
    const plainText = {'Content-Type': 'text/plain; charset=utf-8'};

    it('describes the failure by its status', async () => {
      respondWith(null, {status: 500, statusText: 'Internal Server Error'});
      await rejectsWith('Request failed with status 500 Internal Server Error');
    });

    it('leaves out a missing status text', async () => {
      respondWith(null, {status: 500});
      await rejectsWith('Request failed with status 500');
    });

    it('adds the Error header, ahead of the body', async () => {
      respondWith('from body', {
        status: 400,
        headers: {...plainText, Error: 'from header'},
      });
      await rejectsWith('Request failed with status 400 - from header');
    });

    it('adds a plain text body', async () => {
      respondWith('from body', {status: 400, headers: plainText});
      await rejectsWith('Request failed with status 400 - from body');
    });

    it('falls back to the body when the Error header is blank', async () => {
      respondWith('from body', {
        status: 400,
        headers: {...plainText, Error: ' '},
      });
      await rejectsWith('Request failed with status 400 - from body');
    });

    it('ignores an HTML body', async () => {
      respondWith('<html></html>', {
        status: 502,
        headers: {'Content-Type': 'text/html'},
      });
      await rejectsWith('Request failed with status 502');
    });

    it('ignores a body without a content type', async () => {
      const response = new Response('from body', {status: 502});
      response.headers.delete('Content-Type');
      fetchMock.mock.mockImplementation(() => Promise.resolve(response));
      await rejectsWith('Request failed with status 502');
    });

    it('collapses whitespace into a single line', async () => {
      respondWith('\n first\r\n\tsecond  third \n', {
        status: 400,
        headers: plainText,
      });
      await rejectsWith('Request failed with status 400 - first second third');
    });

    it('cuts the detail off at 500 characters', async () => {
      respondWith('x'.repeat(501), {status: 400, headers: plainText});
      await rejectsWith(`Request failed with status 400 - ${'x'.repeat(500)}`);
    });
  });

  it('passes on a network error', async () => {
    const error = new TypeError('fetch failed');
    fetchMock.mock.mockImplementation(() => Promise.reject(error));
    await assert.rejects(fetchRelation(12345), (actual) => actual === error);
  });

  it('rejects when a successful response is not JSON', async () => {
    respondWith('<html></html>', {status: 200});
    await assert.rejects(fetchRelation(12345), SyntaxError);
  });
});
