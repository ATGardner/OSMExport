# Changelog

## [2.9.5](https://github.com/ATGardner/OSMExport/compare/v2.9.4...v2.9.5) (2027-01-01)


### Bug Fixes

* **deps:** update dependency slug to v12.0.2 ([#744](https://github.com/ATGardner/OSMExport/issues/744)) ([f3c628a](https://github.com/ATGardner/OSMExport/commit/f3c628a0708a686157cdb70152b1f770e5217f8a))

## [2.9.4](https://github.com/ATGardner/OSMExport/compare/v2.9.3...v2.9.4) (2026-12-31)


### Bug Fixes

* **app:** keep the original name of downloaded files ([#743](https://github.com/ATGardner/OSMExport/issues/743)) ([4e21a06](https://github.com/ATGardner/OSMExport/commit/4e21a0676cfe7b9ee936f87f824e477052201716))
* **osm2gpx:** leave out way points when there are no markers, and add unit tests ([#742](https://github.com/ATGardner/OSMExport/issues/742)) ([da755ac](https://github.com/ATGardner/OSMExport/commit/da755ac157bd917b147ce963f1db8977445da141))
* **relation:** create all markers on long segments and support markerDiff=0 ([#740](https://github.com/ATGardner/OSMExport/issues/740)) ([36414d5](https://github.com/ATGardner/OSMExport/commit/36414d522e994218f0e085ccfef5a78f31b7e4b5))

## [2.9.3](https://github.com/ATGardner/OSMExport/compare/v2.9.2...v2.9.3) (2026-12-31)


### Bug Fixes

* **metrics:** stop geodesy's Number methods crashing the app on startup ([#735](https://github.com/ATGardner/OSMExport/issues/735)) ([9c85683](https://github.com/ATGardner/OSMExport/commit/9c8568305bf705a7334cd9e09bb55e47a34b1b92))

## [2.9.2](https://github.com/ATGardner/OSMExport/compare/v2.9.1...v2.9.2) (2026-12-28)


### Bug Fixes

* **deps:** move runtime to Node 26 to match @types/node ([#620](https://github.com/ATGardner/OSMExport/issues/620)) ([4df48d6](https://github.com/ATGardner/OSMExport/commit/4df48d69717333ce3393ce0e4f66a00198e9d114))
* **deps:** replace deprecated prom-client with @prometheus-io/client ([#693](https://github.com/ATGardner/OSMExport/issues/693)) ([8df6a36](https://github.com/ATGardner/OSMExport/commit/8df6a36a883318a432f3af54b6e5e5b863308dce))
* **deps:** update dependency @placemarkio/tokml to v0.4.0 ([#635](https://github.com/ATGardner/OSMExport/issues/635)) ([4022911](https://github.com/ATGardner/OSMExport/commit/40229113b625878311436507f4eb1d646b5492b1))
* **deps:** update dependency express to v5.3.0 ([#627](https://github.com/ATGardner/OSMExport/issues/627)) ([4dbd991](https://github.com/ATGardner/OSMExport/commit/4dbd99160a8e6a5a032833a8acb4c7ce60dab340))
* **deps:** update dependency gpx-builder to v6.1.0 ([#683](https://github.com/ATGardner/OSMExport/issues/683)) ([ca3394c](https://github.com/ATGardner/OSMExport/commit/ca3394c39c1b493b79367ae6e52f47fa1ca48ee2))
* **deps:** update dependency moment to v2.31.0 ([#599](https://github.com/ATGardner/OSMExport/issues/599)) ([53ea17a](https://github.com/ATGardner/OSMExport/commit/53ea17a959f7412a843aac3bc1de46269f032009))
* **deps:** update dependency osm2geojson-lite to v3 ([#677](https://github.com/ATGardner/OSMExport/issues/677)) ([660cce8](https://github.com/ATGardner/OSMExport/commit/660cce84874f7d8503b115b88e6a27fe42e9c203))
* **deps:** update dependency yargs to v18.2.1 ([#703](https://github.com/ATGardner/OSMExport/issues/703)) ([2fe2721](https://github.com/ATGardner/OSMExport/commit/2fe27211f68ab311eee954bd53156468c2c9cbb1))
* **docker:** pin the multi-arch node index, not the amd64 manifest ([#728](https://github.com/ATGardner/OSMExport/issues/728)) ([515772c](https://github.com/ATGardner/OSMExport/commit/515772c7c8dfddc778636fbf3485af6358b4c511))

## [2.9.1](https://github.com/ATGardner/OSMExport/compare/v2.9.0...v2.9.1) (2026-09-11)


### Bug Fixes

* replace osmtogeojson with osm2geojson-lite ([#594](https://github.com/ATGardner/OSMExport/issues/594)) ([478796e](https://github.com/ATGardner/OSMExport/commit/478796e404128478d18a4538cbdc436663fccd02))

## [2.9.0](https://github.com/ATGardner/OSMExport/compare/v2.8.0...v2.9.0) (2026-08-18)


### Features

* add /healthz and /readyz probes with a graceful drain ([#570](https://github.com/ATGardner/OSMExport/issues/570)) ([000b6e8](https://github.com/ATGardner/OSMExport/commit/000b6e88d97be3d957519389abace0685b3a8a6f))

## [2.8.0](https://github.com/ATGardner/OSMExport/compare/v2.7.1...v2.8.0) (2026-08-17)


### Features

* **chart:** ship the Grafana dashboard from the chart ([#567](https://github.com/ATGardner/OSMExport/issues/567)) ([319a51f](https://github.com/ATGardner/OSMExport/commit/319a51f45b3bc957ed932cd5fcc6deeba36fd6a8))

## [2.7.1](https://github.com/ATGardner/OSMExport/compare/v2.7.0...v2.7.1) (2026-08-17)


### Bug Fixes

* **renovate:** correct matchDatasources to matchManagers for dockerfile ([#563](https://github.com/ATGardner/OSMExport/issues/563)) ([89d8dd6](https://github.com/ATGardner/OSMExport/commit/89d8dd62b6c544e069d4d037f252a8322c5ca498))
* **renovate:** stop disabling GitHub Actions updates ([#559](https://github.com/ATGardner/OSMExport/issues/559)) ([b4237bd](https://github.com/ATGardner/OSMExport/commit/b4237bdca1a0ce31ce111a4a80c29f8f957675d1))

## [2.7.0](https://github.com/ATGardner/OSMExport/compare/v2.6.0...v2.7.0) (2026-08-16)


### Features

* **logger:** set the log level from LOG_LEVEL ([#555](https://github.com/ATGardner/OSMExport/issues/555)) ([47aa591](https://github.com/ATGardner/OSMExport/commit/47aa59168681a4282f6522ad909ad619161f5769))

## [2.6.0](https://github.com/ATGardner/OSMExport/compare/v2.5.0...v2.6.0) (2026-08-16)


### Features

* **observability:** add a Grafana dashboard for the exported metrics ([#552](https://github.com/ATGardner/OSMExport/issues/552)) ([4a3ac9e](https://github.com/ATGardner/OSMExport/commit/4a3ac9e6ed1b2e0e89f77fc328ef9568387fd360))


### Bug Fixes

* **osm:** send the real app version in the User-Agent ([#554](https://github.com/ATGardner/OSMExport/issues/554)) ([ec2cb76](https://github.com/ATGardner/OSMExport/commit/ec2cb7621bc187dce1e8897a08451628cb75db86))

## [2.5.0](https://github.com/ATGardner/OSMExport/compare/v2.4.0...v2.5.0) (2026-08-15)


### Features

* **export:** add kml and kmz endpoints for Google Earth ([#544](https://github.com/ATGardner/OSMExport/issues/544)) ([acec9a4](https://github.com/ATGardner/OSMExport/commit/acec9a40dd27f96c14c9c09c773c0229de3f3154))


### Bug Fixes

* **api:** answer 404 for a relation OSM cannot return ([#547](https://github.com/ATGardner/OSMExport/issues/547)) ([1300882](https://github.com/ATGardner/OSMExport/commit/1300882dc4e5bcf3e85546a8048fc27117220c30))
* **osm:** fetch relations from the OSM API instead of Overpass ([#545](https://github.com/ATGardner/OSMExport/issues/545)) ([78f252f](https://github.com/ATGardner/OSMExport/commit/78f252f144d91b68924143c0121c11f92a61c839))

## [2.4.0](https://github.com/ATGardner/OSMExport/compare/v2.3.0...v2.4.0) (2026-08-14)


### Features

* **logging:** cap the log files by size and count ([#540](https://github.com/ATGardner/OSMExport/issues/540)) ([32fd443](https://github.com/ATGardner/OSMExport/commit/32fd443efe57a62ac81fb5dff4f78c2931b3bb08))
* **metrics:** export prometheus metrics on a separate port ([#542](https://github.com/ATGardner/OSMExport/issues/542)) ([77bc227](https://github.com/ATGardner/OSMExport/commit/77bc227e5ae0b20155fcbef8c92ae240fb7c7413))


### Bug Fixes

* **logging:** write to stdout in production ([#543](https://github.com/ATGardner/OSMExport/issues/543)) ([1f5be29](https://github.com/ATGardner/OSMExport/commit/1f5be296b2e68a72bbd4c00e760fb648f28863e7))

## [2.3.0](https://github.com/ATGardner/OSMExport/compare/v2.2.0...v2.3.0) (2026-08-14)


### Features

* **api:** validate query params and reject bad input with 400 ([#537](https://github.com/ATGardner/OSMExport/issues/537)) ([b101685](https://github.com/ATGardner/OSMExport/commit/b1016855c91662f625625b6433a6e04a2e6a1720))
* **chart:** add optional PVC for the winston log files ([#539](https://github.com/ATGardner/OSMExport/issues/539)) ([96e6287](https://github.com/ATGardner/OSMExport/commit/96e628751f7b1a93d86675236d7f3fd17d7584ad))

## [2.2.0](https://github.com/ATGardner/OSMExport/compare/v2.1.1...v2.2.0) (2026-08-13)


### Features

* **chart:** add HTTPRoute and Ingress templates ([#531](https://github.com/ATGardner/OSMExport/issues/531)) ([b6c62bc](https://github.com/ATGardner/OSMExport/commit/b6c62bc85c7b1f982d8e913bc25a227770c818fe))
* **ci:** build the image for amd64 and arm64 ([#534](https://github.com/ATGardner/OSMExport/issues/534)) ([77d00ee](https://github.com/ATGardner/OSMExport/commit/77d00ee12a5f7b5aaeb553a4616b2ae8d55a6748))


### Bug Fixes

* **ci:** publish release charts without the `v` prefix ([#529](https://github.com/ATGardner/OSMExport/issues/529)) ([e6d08bb](https://github.com/ATGardner/OSMExport/commit/e6d08bbe4be2abd6584a5a4c811b2dc52db9d3b9))
* **ci:** sweep unreferenced package versions by reachability ([#535](https://github.com/ATGardner/OSMExport/issues/535)) ([f4dd787](https://github.com/ATGardner/OSMExport/commit/f4dd787f21a697022d2b84579cbc60946fb27ba0))

## [2.1.1](https://github.com/ATGardner/OSMExport/compare/v2.1.0...v2.1.1) (2026-08-13)


### Bug Fixes

* **ci:** only run CI on branch pushes, not tags ([#526](https://github.com/ATGardner/OSMExport/issues/526)) ([9b12214](https://github.com/ATGardner/OSMExport/commit/9b122142d8b52d884174434da044bad4b47c1696))
* **ci:** wait before pruning a deleted branch's images ([#528](https://github.com/ATGardner/OSMExport/issues/528)) ([5c81885](https://github.com/ATGardner/OSMExport/commit/5c81885312f58ec12818d6d307f10374ca9f51c1))

## [2.1.0](https://github.com/ATGardner/OSMExport/compare/v2.0.1...v2.1.0) (2026-08-13)


### Features

* add GitHub Actions workflow to enforce conventional PR titles ([#520](https://github.com/ATGardner/OSMExport/issues/520)) ([8e8cb68](https://github.com/ATGardner/OSMExport/commit/8e8cb682fefb89770d4ae60d30c09ce0d72732a9))


### Bug Fixes

* **ci:** run release-please with a GitHub App token ([#525](https://github.com/ATGardner/OSMExport/issues/525)) ([35be176](https://github.com/ATGardner/OSMExport/commit/35be176405c7be1b4e75208cc78285c2afa1edb0))
* **deps:** Lock file maintenance ([#523](https://github.com/ATGardner/OSMExport/issues/523)) ([6969204](https://github.com/ATGardner/OSMExport/commit/6969204027d4756b264a0884c36f47d96d48a7e0))
